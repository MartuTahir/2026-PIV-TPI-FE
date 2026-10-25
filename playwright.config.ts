import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    ...devices['Desktop Chrome'],
    channel: 'msedge',
    baseURL: 'http://127.0.0.1:4200',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm.cmd run mock:auth',
      url: 'http://127.0.0.1:8001/api/users/me',
      timeout: 30_000,
      reuseExistingServer: true,
    },
    {
      command: 'npm.cmd run dev -- --host 127.0.0.1 --open=false',
      url: 'http://127.0.0.1:4200',
      timeout: 300_000,
      reuseExistingServer: true,
    },
  ],
});
