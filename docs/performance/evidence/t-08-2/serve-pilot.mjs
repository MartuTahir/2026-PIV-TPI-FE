import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evidenceDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(evidenceDirectory, '..', '..', '..', '..');
const resultsDirectory = path.join(evidenceDirectory, 'browser-results');
const port = Number(process.env.T08_2_PORT ?? 43182);

const contentTypes = {
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};

await mkdir(resultsDirectory, { recursive: true });

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (request.method === 'POST' && url.pathname === '/__pilot_result__') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const safeName = String(result.model).replace(/[^a-z0-9_-]+/giu, '_');
      await writeFile(
        path.join(resultsDirectory, `${safeName}.json`),
        `${JSON.stringify({ ...result, recordedAt: new Date().toISOString() }, null, 2)}\n`,
        'utf8',
      );
      response.writeHead(204);
      response.end();
      return;
    }

    const requestedPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const filePath = path.resolve(repositoryRoot, requestedPath || 'index.html');
    if (!filePath.startsWith(`${repositoryRoot}${path.sep}`)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error('Not a file');
    const body = await readFile(filePath);
    response.writeHead(200, {
      'Content-Type':
        contentTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`T-08.2 evidence server: http://127.0.0.1:${port}/`);
});
