/** Profile card of another account (`GET /api/users/profile/{id}/mini`). */
export interface MiniProfile {
  id: string;
  firstNames: string;
  lastNames: string;
  githubUsername?: string | null;
  /** Presigned GET url (valid ~1h), or null when the user has no avatar. */
  avatarUrl?: string | null;
  /** Presigned GET url (valid ~1h), or null when the user has no banner. */
  bannerUrl?: string | null;
  description?: string | null;
}
