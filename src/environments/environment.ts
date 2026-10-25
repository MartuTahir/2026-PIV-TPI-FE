export const environment = {
  production: false,
  godMode: true,
  apiUrl: '/api',
  // Organization logo (SYS-07) is supported by the backoffice API.
  organizationLogoEnabled: true,
  // Public OAuth client id of the Google sign-in (not a secret). The backend checks it against the token's
  // audience. Blank keeps the buttons visible but answers "not available".
  googleClientId: '958751134076-h5d4ra88u93ldbnnlchijd5japgglpa9.apps.googleusercontent.com',
  // Custom sounds for notifications and chat events by microservice
  customNotificationSoundsEnabled: true,
};
