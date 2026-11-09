import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Run after `node scripts/3d/preview-reward-chest.mjs`. This tests rendering and
// walking in the real engine; availability is controlled locally, not via a gateway.
const output = 'docs/pr-screenshots/reward-chest-area';
await mkdir(output, { recursive: true });
const cases = [
  ['forest', 'meadow'],
  ['sandstone', 'meadow'],
  ['desert', 'desert'],
  ['snow', 'snow'],
  ['lava', 'lava'],
  ['space', 'space'],
  ['japan', 'japan'],
  ['cyberpunk', 'cyberpunk'],
  ['zombie', 'zombie'],
  ['cemetery', 'cemetery'],
  ['pirate', 'pirate'],
];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = process.argv.includes('--resume')
  ? JSON.parse(await readFile(`${output}/checks.json`, 'utf8'))
  : [];
try {
  for (const [name, biome] of cases) {
    if (results.some(result => result.catalogue === name)) continue;
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(`http://127.0.0.1:5188/reward-chest?biome=${biome}`);
    await page.waitForFunction(
      () =>
        window.chestPreview?.ready && window.chestPreview.world.rewardChest && window.nearMarket,
      {},
      { timeout: 120_000 },
    );
    if (biome === 'pirate') {
      assert.equal(
        await page.evaluate(() => {
          const { world, layout } = window.chestPreview;
          const area = layout.rewardChestArea;
          return world.pirateTentacles.every(({ mesh }) =>
            [...area.tiles, ...area.connection].every(tile => {
              const [x, z] = world.ax(tile.q, tile.r);
              return Math.hypot(mesh.position.x - x, mesh.position.z - z) > world.sx * 4;
            }),
          );
        }),
        true,
      );
    }
    assert.equal(
      await page.evaluate(() => window.chestPreview.world.rewardChestAura.root.visible),
      true,
    );
    await page.evaluate(() => {
      const { world } = window.chestPreview;
      world.setRewardChestAvailable(false);
    });
    assert.equal(
      await page.evaluate(() => window.chestPreview.world.rewardChestAura.root.visible),
      false,
    );
    await page.evaluate(() => {
      const { world, layout } = window.chestPreview;
      world.setRewardChestAvailable(true);
      const [x, z] = world.ax(layout.rewardChestArea.chest.q, layout.rewardChestArea.chest.r);
      world.walkTo(x + 0.8, z);
    });
    await page.waitForFunction(
      () => window.nearRewardChest && !window.nearMarket,
      {},
      { timeout: 60_000 },
    );
    await page.evaluate(() => window.chestPreview.frameArea());
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${output}/${name}.png` });
    await page.evaluate(() => window.chestPreview.world.setEffectsEnabled(false));
    const staticState = await page.evaluate(() => {
      const aura = window.chestPreview.world.rewardChestAura;
      return {
        ring: aura.root.visible,
        glow: aura.glow.visible,
        particles: aura.particles.visible,
      };
    });
    assert.deepEqual(staticState, { ring: true, glow: false, particles: false });
    await page.evaluate(() => {
      const { world } = window.chestPreview;
      world.reducedMotion = true;
      world.setEffectsEnabled(true);
    });
    assert.equal(
      await page.evaluate(() => window.chestPreview.world.rewardChestAura.particles.visible),
      false,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      window.chestPreview.frameArea();
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${output}/${name}-mobile.png` });
    await page.evaluate(() => {
      const { world } = window.chestPreview;
      world.camController.cancelFocus();
    });
    await page.waitForFunction(() => window.chestPreview.world.camController.mode === 'follow');
    await page.evaluate(() => {
      const { world } = window.chestPreview;
      const [x, z] = world.ax(-2, -1);
      world.walkTo(x, z);
    });
    await page.waitForFunction(
      () => window.nearMarket && !window.nearRewardChest,
      {},
      { timeout: 60_000 },
    );
    assert.deepEqual(errors, []);
    await page.evaluate(() => window.chestPreview.world.destroy());
    assert.equal(await page.evaluate(() => window.chestPreview.world.rewardChestAura), null);
    results.push({
      catalogue: name,
      biome,
      walking: 'passed',
      marketAndChest: 'passed',
      availability: 'passed',
      effectsOff: 'passed',
      reducedMotion: 'passed',
      teardown: 'passed',
    });
    process.stdout.write(`${name}: passed\n`);
    await page.close();
  }
} finally {
  await browser.close();
  await writeFile(`${output}/checks.json`, JSON.stringify(results, null, 2) + '\n');
}
