import { UpdateWorkspacePalette } from '../../../../src/workspace/domain/services/workspace-update-palette';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';

describe('Changing the workspace palette', () => {
  let repository: MockWorkspaceRepository;
  let service: UpdateWorkspacePalette;

  beforeEach(() => {
    repository = new MockWorkspaceRepository();
    repository.seed(new Workspace({ id: 'ws-1', name: 'One', slug: 'one', description: '' }));
    service = new UpdateWorkspacePalette(repository);
  });

  it.each(['rose', 'custom:#1a2b3c'])('accepts %s', async (palette) => {
    expect((await service.execute({ workspaceId: 'ws-1', palette })).palette).toBe(palette);
  });

  it('accepts none, to go back to the default', async () => {
    expect((await service.execute({ workspaceId: 'ws-1', palette: null })).palette).toBeNull();
  });

  it.each(['pink', 'custom:red', 'custom:#12345', ''])('refuses %p with a validation error (a 400), naming the ones that exist', async (palette) => {
    const error = await service.execute({ workspaceId: 'ws-1', palette }).catch((e) => e);
    expect(error).toBeInstanceOf(DomainValidationError);
    expect(error.message).toContain('green, blue');
  });
});
