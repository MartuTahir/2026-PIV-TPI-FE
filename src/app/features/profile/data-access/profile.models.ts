/**
 * Represents detailed user profile data.
 */
export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  githubUsername?: string;
  avatarUrl?: string;
  bio?: string;
}
