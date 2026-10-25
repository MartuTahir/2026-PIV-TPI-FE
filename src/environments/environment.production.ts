export const environment = {
  production: true,
  godMode: false,
  apiUrl: '/api',
  // Organization logo (SYS-07). Off until the backend knows the key: the shell keeps the text brand
  // and the settings form hides the logo field.
  organizationLogoEnabled: false,
  // Public OAuth client id of the Google sign-in (not a secret). The backend checks it against the token's
  // audience. Blank keeps the buttons visible but answers "not available".
  googleClientId: '958751134076-h5d4ra88u93ldbnnlchijd5japgglpa9.apps.googleusercontent.com',
  // Custom sounds for notifications and chat events by microservice
  customNotificationSoundsEnabled: true,
  // Practical challenge rubric tab edits the hybrid grading plan (`/grading-plan`) instead of the
  // legacy rubric. Off until the backend ships it; preview it with `npm run dev:grading-plan`.
  gradingPlanEnabled: false,
};
