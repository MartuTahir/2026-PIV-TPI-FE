export const environment = {
  production: false,
  godMode: true,
  apiUrl: '/api',
  // Organization logo (SYS-07). Supported by the backend since V44; the settings form exposes it.
  organizationLogoEnabled: true,
  // Public OAuth client id of the Google sign-in (not a secret). The backend checks it against the token's
  // audience. Blank keeps the buttons visible but answers "not available".
  googleClientId: '958751134076-h5d4ra88u93ldbnnlchijd5japgglpa9.apps.googleusercontent.com',
  // Custom sounds for notifications and chat events by microservice
  customNotificationSoundsEnabled: true,
  // Practical challenge rubric tab edits the hybrid grading plan (`/grading-plan`) instead of the
  // legacy rubric. Off until the backend ships it; preview it with `npm run dev:grading-plan`.
  gradingPlanEnabled: false,
  // Coins prizes in chests (DEC-035 H6): the professor's form offers them. Turn it on together with
  // tpi-market `market.chests.coin-prizes.enabled`; with that one off the backend answers 400.
  chestCoinPrizesEnabled: true,
  // Variant pools of a practical challenge: the base editor gets a "variants" tab. Off in production
  // until the pool is validated visually.
  variantsEnabled: true,
  // Whole course created from one JSON document (course-import). Off in production until released.
  courseJsonImportEnabled: true,
  // Open comments of a survey on the KPI dashboard (admin/reports/kpis). Off in production until T02
  // sends them in an order that does not tell when each one was written (tpi-course#287).
  surveyCommentsEnabled: true,
  // A normal challenge keeps opening after its free attempts and pays with a life (Motor issue
  // #449). Off until the Motor removes its hard 1 + retries cap; while off the introduction keeps
  // blocking the series at attempts_left = 0, so the student never gets an attempts-exhausted error.
  lifePaidAttemptsEnabled: false,
};
