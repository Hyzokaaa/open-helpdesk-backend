import { CreateOrganization } from '../../../src/organization/domain/services/organization-create';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockOrganizationRepository } from '../../mocks/mock-organization.repository';

describe('Creating an organization', () => {
  it('keeps the internal notes written while creating it, and starts with no logo nor icon', async () => {
    const organizations = new MockOrganizationRepository();
    const create = new CreateOrganization(new FakeIdGenerator('org'), organizations);

    const withNotes = await create.execute({ name: 'Acme', description: null, notes: 'VIP, call before visiting', domains: ['acme.com'], workspaceId: 'ws' });
    const without = await create.execute({ name: 'Beta', description: null, domains: [], workspaceId: 'ws' });

    expect(await organizations.findById(withNotes.getId())).toMatchObject({ notes: 'VIP, call before visiting', logo: null, icon: null });
    expect(without.notes).toBeNull();
  });
});
