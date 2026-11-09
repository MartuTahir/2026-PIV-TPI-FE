export const environment = {
  production: true,
  godMode: false,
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
  gradingPlanEnabled: true,
  // Coins prizes in chests (DEC-035 H6). Off until Accounting credits them; on with the backend flag.
  chestCoinPrizesEnabled: false,
  // Variant pools of a practical challenge. Off until the pool is validated visually (see environment.ts).
  variantsEnabled: false,
  // Whole course created from one JSON document (course-import). Off in production until released.
  courseJsonImportEnabled: false,
<<<<<<< HEAD
  // Open comments of a survey on the KPI dashboard. Off until T02 sends them in an order that does not
  // tell when each one was written (tpi-course#287): the browser would receive newest first.
  surveyCommentsEnabled: false,
=======
  // Open comments of a survey on the KPI dashboard. On since tpi-course#292 orders them by answer id
  // (tpi-course#287). Turned on before that was confirmed deployed and the id confirmed random (v4): with
  // the older Cursos the browser still receives them newest first. Turn it off if that is the case.
  surveyCommentsEnabled: true,
>>>>>>> origin/develop
};
