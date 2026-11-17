import { expect } from 'vitest';

import monaco from './monaco-setup';
import { createMonacoLoader } from './monaco-loader';

describe('loadMonaco', () => {
  it('loads Monaco once and hands every editor the same instance (#2723)', async () => {
    const loadMonaco = createMonacoLoader(() => Promise.resolve({ default: monaco }));

    const first = loadMonaco();

    expect(loadMonaco()).toBe(first);
    expect(await first).toBe(monaco);
  });

  it('retries the import after a failed load', async () => {
    let attempts = 0;
    const loadMonaco = createMonacoLoader(() => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error('download failed'));
      return Promise.resolve({ default: monaco });
    });

    const first = loadMonaco();
    await expect(first).rejects.toThrow('download failed');

    const retry = loadMonaco();
    expect(retry).not.toBe(first);
    await expect(retry).resolves.toBe(monaco);
    expect(attempts).toBe(2);
  });
});
