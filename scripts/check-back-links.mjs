#!/usr/bin/env node
/**
 * Navigation policy for back links, checked on the sources on every `npm run lint:all` / `npm run verify`.
 *
 * The breadcrumb of the top bar is the way up. A back link stays only where it adds something the
 * breadcrumb cannot: a tab or filters to return to, or where the user came from. Those are all drawn by
 * one component, `<app-back-link>` (shared/ui/back-link), so they look and sit the same on every screen:
 *  - no `<generic-back-link>`: the kit one takes no `queryParams` and `[href]` on it reloads the whole
 *    app; `<app-back-link>` does both well (and is replaced by the kit one once it takes the query).
 *  - no hand-drawn arrow SVG: the kit has the `arrow-left` icon, which `<app-back-link>` already uses.
 *
 * Run directly: `node scripts/check-back-links.mjs`
 */
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = fileURLToPath(new URL('../src/app', import.meta.url));
const KIT_BACK_LINK = /<generic-back-link/;
const HAND_DRAWN_ARROW = 'm12 19-7-7 7-7';
/** The step back of the offer form is a wizard step, not navigation between screens. */
const ALLOWED_ARROW = ['offer-form.component.ts'];

async function collect(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await collect(path, out);
    else if (/\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) out.push(path);
  }
  return out;
}

const kitBackLinks = [];
const handDrawnArrows = [];
for (const path of await collect(SRC_ROOT)) {
  const source = await readFile(path, 'utf-8');
  if (KIT_BACK_LINK.test(source)) kitBackLinks.push(path);
  if (source.includes(HAND_DRAWN_ARROW) && !ALLOWED_ARROW.some(name => path.endsWith(name))) {
    handDrawnArrows.push(path);
  }
}

const show = paths => paths.map(path => `  ${relative(process.cwd(), path)}`).join('\n');
if (kitBackLinks.length > 0) {
  console.error(
    `<generic-back-link> (use <app-back-link>, which also keeps a tab or filters in the query):
${show(kitBackLinks)}`,
  );
}
if (handDrawnArrows.length > 0) {
  console.error(
    `Hand-drawn back arrow (use <generic-icon name="arrow-left">):\n${show(handDrawnArrows)}`,
  );
}
if (kitBackLinks.length > 0 || handDrawnArrows.length > 0) process.exit(1);
console.log('Back links follow the navigation policy.');
