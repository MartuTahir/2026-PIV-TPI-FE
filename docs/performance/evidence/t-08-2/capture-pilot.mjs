import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evidenceDirectory = path.dirname(fileURLToPath(import.meta.url));
const capturesDirectory = path.join(evidenceDirectory, 'captures');
const chromePath =
  process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const models = ['Skeleton_Warrior', 'cactus_3', 'Spaceprobe-dec', 'avatar-low-poly-approved'];

await mkdir(capturesDirectory, { recursive: true });

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForJsonEndpoint(port) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) return response.json();
    } catch {
      // Chrome has not opened the debugging endpoint yet.
    }
    await wait(250);
  }
  throw new Error(`Chrome DevTools endpoint did not open on port ${port}.`);
}

function connect(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;

  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });

  const opened = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  return {
    opened,
    send(method, params = {}) {
      const id = nextId;
      nextId += 1;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

async function captureModel(model, index) {
  const port = 9320 + index;
  const profile = path.join(os.tmpdir(), `t08-2-cdp-${model}-${Date.now()}`);
  const browser = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--enable-unsafe-swiftshader',
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${port}`,
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  );

  try {
    const targets = await waitForJsonEndpoint(port);
    const target = targets.find(candidate => candidate.type === 'page');
    if (!target) throw new Error('Chrome did not expose a page target.');
    const cdp = connect(target.webSocketDebuggerUrl);
    await cdp.opened;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 780,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Page.navigate', {
      url:
        'http://127.0.0.1:43182/docs/performance/evidence/t-08-2/viewer.html?model=' +
        encodeURIComponent(model),
    });

    let ready;
    for (let attempt = 0; attempt < 240; attempt += 1) {
      const evaluation = await cdp.send('Runtime.evaluate', {
        expression: 'document.body?.dataset?.ready ?? null',
        returnByValue: true,
      });
      ready = evaluation.result.value;
      if (ready === 'true' || ready === 'error') break;
      await wait(250);
    }

    if (ready !== 'true') {
      const evaluation = await cdp.send('Runtime.evaluate', {
        expression: 'window.__PILOT_RESULT__ ?? { error: "Timed out waiting for viewer" }',
        returnByValue: true,
      });
      throw new Error(JSON.stringify(evaluation.result.value));
    }

    const screenshot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
    });
    await writeFile(
      path.join(capturesDirectory, `${model}-comparison.png`),
      Buffer.from(screenshot.data, 'base64'),
    );
    await cdp.send('Browser.close');
    console.log(`${model}: captured after viewer readiness.`);
  } finally {
    if (!browser.killed) browser.kill();
  }
}

for (const [index, model] of models.entries()) {
  await captureModel(model, index);
}
