import { describe, expect, it } from 'vitest';

import { attentionGroups } from './organization-attention';
import { PlatformOrganization } from './platform-organizations.models';

function organization(overrides: Partial<PlatformOrganization>): PlatformOrganization {
  return {
    id: 'org',
    slug: 'org',
    name: 'Org',
    status: 'ACTIVE',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    initialAdminInvitationId: null,
    initialAdminInvitation: null,
    allowedEmailDomains: ['org.edu'],
    displayName: 'Org',
    logoUrl: 'https://org.edu/logo.png',
    ...overrides,
  };
}

describe('attentionGroups', () => {
  it('returns no groups when every organization is fully configured and active', () => {
    expect(attentionGroups([organization({ id: 'a' })])).toEqual([]);
  });

  it('flags missing logo or display name as incomplete branding', () => {
    const noLogo = organization({ id: 'a', logoUrl: null });
    const blankName = organization({ id: 'b', displayName: '  ' });
    const groups = attentionGroups([noLogo, blankName]);
    expect(groups).toEqual([{ kind: 'incompleteBranding', organizations: [noLogo, blankName] }]);
  });

  it('flags an empty allowed-domain list', () => {
    const open = organization({ id: 'a', allowedEmailDomains: [] });
    expect(attentionGroups([open])).toEqual([{ kind: 'noDomains', organizations: [open] }]);
  });

  it('lists suspended organizations only under suspended, whatever else they lack', () => {
    const suspended = organization({
      id: 'a',
      status: 'SUSPENDED',
      logoUrl: null,
      allowedEmailDomains: [],
    });
    expect(attentionGroups([suspended])).toEqual([
      { kind: 'suspended', organizations: [suspended] },
    ]);
  });

  it('orders groups branding, domains, suspended and lets one organization sit in two groups', () => {
    const bare = organization({ id: 'a', logoUrl: undefined, allowedEmailDomains: [] });
    const suspended = organization({ id: 'b', status: 'SUSPENDED' });
    expect(attentionGroups([suspended, bare]).map(group => group.kind)).toEqual([
      'incompleteBranding',
      'noDomains',
      'suspended',
    ]);
  });
});
