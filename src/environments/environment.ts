export const environment = {
  production: false,
  godMode: true,
  apiUrl: '/api',
  // Organization logo (SYS-07). Supported by the backend since V44: the shell draws the logo
  // brand (falling back to text "TUP") and the settings form exposes the logo field.
  organizationLogoEnabled: true,
  // Public OAuth client id of the Google sign-in (not a secret). The backend checks it against the token's
  // audience. Blank keeps the buttons visible but answers "not available".
  googleClientId: '958751134076-h5d4ra88u93ldbnnlchijd5japgglpa9.apps.googleusercontent.com',
  // Custom sounds for notifications and chat events by microservice
  customNotificationSoundsEnabled: true,
  // Practical challenge rubric tab edits the hybrid grading plan (`/grading-plan`) instead of the
  // legacy rubric. Off until the backend ships it; preview it with `npm run dev:grading-plan`.
  gradingPlanEnabled: false,
  // Professor credit administration sends its writes (allocation and top-up in credits, llm-service
  // PR #332). Off until that backend is deployed on the server; the form can be prepared meanwhile.
  courseCreditWritesEnabled: false,
};
