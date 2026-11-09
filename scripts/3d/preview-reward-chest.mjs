import { createJapanPreviewServer } from './preview-japan.mjs';

// Reuse the real-engine preview server, asset mapping and Angular DI fixture.
const server = await createJapanPreviewServer(5188, 'node_modules/.cache/reward-chest-preview');
server.middlewares.use('/reward-chest', async (_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end(
    await server.transformIndexHtml(
      '/reward-chest',
      `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reward chest area · Real engine preview</title>
<style>html,body{margin:0;height:100%;overflow:hidden}canvas{display:block;width:100%!important;height:100%!important}</style>
<canvas aria-label="Reward chest area preview"></canvas>
<script type="module" src="/scripts/3d/reward-chest-preview.mjs"></script></html>`,
    ),
  );
});
process.stdout.write('Reward chest preview: http://127.0.0.1:5188/reward-chest?biome=japan\n');
