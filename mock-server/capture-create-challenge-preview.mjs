/** Headed Chrome preview; uses a temporary Playwright Core install outside the repository. */
import { mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const library = path.join(
  os.tmpdir(),
  'create-challenge-playwright-tools',
  'node_modules',
  'playwright-core',
  'index.mjs',
);
const { chromium } = await import(pathToFileURL(library).href);
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: false,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const base = 'http://127.0.0.1:4398';
const login = await context.request.post(`${base}/api/users/public/auth/login`, {
  data: { email: 'profesor@utn.edu.ar', password: 'profesor123' },
});
if (!login.ok()) throw new Error(`Dummy login failed: ${login.status()}`);
const challenge = await login.json();
const verify = await context.request.post(`${base}/api/users/public/auth/2fa/verify`, {
  data: { challengeId: challenge.challengeId, code: '000000' },
});
if (!verify.ok()) throw new Error(`Dummy 2FA failed: ${verify.status()}`);
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {
  if (response.url().includes('/api/') && response.status() >= 400)
    errors.push(`${response.status()} ${response.url()}`);
});
await page.goto(`${base}/challenges/new?courseCohortId=11111111-1111-4111-8111-111111111111`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3000);
const output = path.resolve('artifacts/create-challenge-preview');
await mkdir(output, { recursive: true });
for (const width of [1440, 1024, 768]) {
  await page.setViewportSize({ width, height: 900 });
  await page.screenshot({ path: path.join(output, `empty-${width}.png`), fullPage: true });
}
for (const width of [1440, 1024, 768]) {
  await page.setViewportSize({ width, height: 900 });
  await page.getByText('C#', { exact: true }).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(output, `unavailable-${width}.png`), fullPage: false });
}
await page.setViewportSize({ width: 1440, height: 900 });
await page.getByTestId('submit-challenge').click();
await page.waitForTimeout(300);
for (const width of [1440, 1024, 768]) {
  await page.setViewportSize({ width, height: 900 });
  await page.screenshot({ path: path.join(output, `validation-${width}.png`), fullPage: true });
}
process.stdout.write(`URL ${page.url()}\n`);
process.stdout.write(
  `TEXT ${JSON.stringify((await page.locator('body').innerText()).slice(0, 5000))}\n`,
);
process.stdout.write(
  `BUTTONS ${JSON.stringify(await page.getByRole('button').allTextContents())}\n`,
);
process.stdout.write(`ERRORS ${JSON.stringify(errors)}\n`);
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: 'domcontentloaded' });
process.stdout.write('Chrome remains open. Stop this process when review is complete.\n');
await new Promise(() => {});
