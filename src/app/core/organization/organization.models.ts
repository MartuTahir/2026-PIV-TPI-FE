/** Public branding and sign-in policy returned for one organization slug. */
export interface PublicOrganization {
  slug: string;
  name: string;
  /** Name shown on the sign-in screen and shell; falls back to `name` when absent. */
  displayName?: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  accessMethods: string[];
  selfRegistration: boolean;
}

/** Name shown on the sign-in screen, sidebar and topbar: `displayName` or, if absent, `name`. */
export function organizationBrandName(
  organization: Pick<PublicOrganization, 'name' | 'displayName'> | null | undefined,
): string {
  const displayName = organization?.displayName?.trim();
  if (displayName) return displayName;
  return organization?.name ?? '';
}
