import { loadMonaco } from './monaco-loader';
import monaco from './monaco-setup';

describe('loadMonaco', () => {
  it('loads Monaco once and hands every editor the same instance (#2723)', async () => {
    const first = loadMonaco();

    expect(loadMonaco()).toBe(first);
    expect(await first).toBe(monaco);
  });
});
