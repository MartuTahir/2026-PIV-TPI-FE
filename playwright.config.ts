import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env['E2E_BASE_URL'] ?? 'http://127.0.0.1:4200';
const channel = process.env['E2E_BROWSER_CHANNEL'];
const devServerPort = new URL(baseURL).port || '4200';
// The grading plan is off in `environment.ts`: its spec runs against a second dev server that
// replaces the environment (`npm run dev:grading-plan`).
const gradingPlanURL = process.env['E2E_GRADING_PLAN_URL'] ?? 'http://127.0.0.1:4201';
const gradingPlanPort = new URL(gradingPlanURL).port || '4201';
const gradingPlanSpec = /grading-plan-prompt\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    ...devices['Desktop Chrome'],
    ...(channel ? { channel } : {}),
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'default', testIgnore: gradingPlanSpec },
    { name: 'grading-plan', testMatch: gradingPlanSpec, use: { baseURL: gradingPlanURL } },
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${devServerPort} --host 127.0.0.1 --open=false`,
      url: baseURL,
      timeout: 300_000,
      reuseExistingServer: true,
    },
    {
      command: `npm run dev:grading-plan -- --port ${gradingPlanPort} --host 127.0.0.1`,
      url: gradingPlanURL,
      timeout: 300_000,
      reuseExistingServer: true,
    },
  ],
});
