/**
 * Represents the onboarding state for a user.
 */
export interface OnboardingState {
  hasLinkedGithub: boolean;
  hasSelectedAvatar: boolean;
  hasCompletedTour: boolean;
}

/**
 * Payload to link a GitHub account.
 */
export interface GithubLinkPayload {
  username: string;
}
