import { PlatformOrganization } from './platform-organizations.models';

/** Reasons an organization appears in the platform home review list, in display order. */
export type AttentionKind = 'incompleteBranding' | 'noDomains' | 'suspended';

/** Organizations that share one review reason. */
export interface AttentionGroup {
  readonly kind: AttentionKind;
  readonly organizations: readonly PlatformOrganization[];
}

const ORDER: readonly AttentionKind[] = ['incompleteBranding', 'noDomains', 'suspended'];

function isBlank(value: string | null | undefined): boolean {
  return !value?.trim();
}

/**
 * Review reasons that hold for one organization, from the list fields alone.
 * A suspended organization only counts as suspended: its setup gaps wait until it is reactivated.
 */
function kindsOf(organization: PlatformOrganization): AttentionKind[] {
  if (organization.status === 'SUSPENDED') return ['suspended'];
  const kinds: AttentionKind[] = [];
  if (isBlank(organization.logoUrl) || isBlank(organization.displayName)) {
    kinds.push('incompleteBranding');
  }
  if (organization.allowedEmailDomains.length === 0) kinds.push('noDomains');
  return kinds;
}

/** Groups the organizations that need a look, skipping empty groups. */
export function attentionGroups(organizations: readonly PlatformOrganization[]): AttentionGroup[] {
  return ORDER.map(kind => ({
    kind,
    organizations: organizations.filter(organization => kindsOf(organization).includes(kind)),
  })).filter(group => group.organizations.length > 0);
}
