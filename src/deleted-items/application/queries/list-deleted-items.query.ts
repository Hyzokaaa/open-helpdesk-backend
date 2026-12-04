import { Query } from '../../../shared/domain/query';
import { SummarizeUsers } from '../../../user/domain/services/user-summarize';
import { DeletedItemKind } from '../../domain/enums/deleted-item-kind.enum';
import { DeletedItemsRepository } from '../../domain/repositories/deleted-items.repository';

interface Props {
  kind: DeletedItemKind;
  workspaceId?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface DeletedItemResponse {
  kind: DeletedItemKind;
  id: string;
  name: string;
  reference: string | null;
  deletedAt: string;
  deletedBy: { id: string; firstName: string; lastName: string } | null;
  workspace: { id: string; name: string; slug: string };
}

export interface ListDeletedItemsResponse {
  items: DeletedItemResponse[];
  total: number;
  page: number;
  limit: number;
}

/** A page of the deleted items of a kind, newest first, with who deleted each as the audit log says. */
export class ListDeletedItemsQuery implements Query<Props, ListDeletedItemsResponse> {
  constructor(
    private readonly repository: DeletedItemsRepository,
    private readonly summarizeUsers: SummarizeUsers,
  ) {}

  async execute(props: Props): Promise<ListDeletedItemsResponse> {
    const page = await this.repository.findPage(props.kind, { workspaceId: props.workspaceId, search: props.search }, props.page, props.limit);
    const deleters = await this.repository.deletedBy(props.kind, page.items.map((i) => i.id));
    const users = await this.summarizeUsers.execute([...deleters.values()]);
    return {
      items: page.items.map((item) => {
        const by = deleters.get(item.id);
        return {
          kind: item.kind,
          id: item.id,
          name: item.name,
          reference: item.reference,
          deletedAt: item.deletedAt.toISOString(),
          deletedBy: (by && users.get(by)) || null,
          workspace: { id: item.workspaceId, name: item.workspaceName, slug: item.workspaceSlug },
        };
      }),
      total: page.total,
      page: page.page,
      limit: page.limit,
    };
  }
}
