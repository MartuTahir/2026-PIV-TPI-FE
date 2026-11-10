import { describe, expect, it, vi, type Mock } from 'vitest';

import {
  type ChunkReloadEnvironment,
  isChunkLoadError,
  reloadOnChunkLoadError,
} from './chunk-load-recovery';

const environment = (
  stored: string | null = null,
): { reload: Mock; setItem: Mock; env: ChunkReloadEnvironment } => {
  const setItem = vi.fn();
  const reload = vi.fn();
  return {
    reload,
    setItem,
    env: {
      now: (): number => 100_000,
      storage: { getItem: (): string | null => stored, setItem },
      reload,
    },
  };
};

describe('chunk load recovery', () => {
  it('recognises the browser messages of a missing lazy chunk', () => {
    expect(
      isChunkLoadError(
        new TypeError('Failed to fetch dynamically imported module: https://x/chunk-ABC.js'),
      ),
    ).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
  });

  it('does not take any other error for a chunk failure', () => {
    expect(isChunkLoadError(new Error('boom'))).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });

  it('reloads the page at the address the navigation was heading to', () => {
    const { env, reload } = environment();
    const error = new TypeError('Failed to fetch dynamically imported module');
    expect(reloadOnChunkLoadError(error, '/challenges/practical/attempts/a-1', env)).toBe(true);
    expect(reload).toHaveBeenCalledWith('/challenges/practical/attempts/a-1');
  });

  it('does not reload twice for the same address in a row', () => {
    const { env, reload } = environment('/challenges/practical/attempts/a-1|95000');
    const error = new TypeError('Failed to fetch dynamically imported module');
    expect(reloadOnChunkLoadError(error, '/challenges/practical/attempts/a-1', env)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads again once the guard window has passed', () => {
    const { env, reload } = environment('/challenges/practical/attempts/a-1|1000');
    const error = new TypeError('Failed to fetch dynamically imported module');
    expect(reloadOnChunkLoadError(error, '/challenges/practical/attempts/a-1', env)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves other errors to the router', () => {
    const { env, reload } = environment();
    expect(reloadOnChunkLoadError(new Error('boom'), '/x', env)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
