import { describe, expect, it, vi } from 'vitest';

import { PracticalLaunchHandoff } from './practical-launch-handoff';

describe('PracticalLaunchHandoff', () => {
  const handlers = (): { retry: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> } => ({
    retry: vi.fn(),
    cancel: vi.fn(),
  });

  it('starts preparing, fails with a reason and goes back to preparing', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.begin('c-1', handlers());
    expect(handoff.progress()).toEqual({ challengeId: 'c-1', phase: 'preparing', failure: null });

    handoff.fail('No se pudo');
    expect(handoff.progress()).toEqual({
      challengeId: 'c-1',
      phase: 'failed',
      failure: 'No se pudo',
    });

    handoff.resume();
    expect(handoff.progress()?.phase).toBe('preparing');
  });

  it('retries only after a failure', () => {
    const handoff = new PracticalLaunchHandoff();
    const h = handlers();
    handoff.begin('c-1', h);

    handoff.retry();
    expect(h.retry).not.toHaveBeenCalled();

    handoff.fail('x');
    handoff.retry();
    expect(h.retry).toHaveBeenCalledTimes(1);
  });

  it('cancels once and forgets everything', () => {
    const handoff = new PracticalLaunchHandoff();
    const h = handlers();
    handoff.begin('c-1', h);

    handoff.cancel();
    handoff.cancel();

    expect(h.cancel).toHaveBeenCalledTimes(1);
    expect(handoff.progress()).toBeNull();
  });

  it('does not cancel a request that already finished', () => {
    const handoff = new PracticalLaunchHandoff();
    const h = handlers();
    handoff.begin('c-1', h);
    handoff.finish('att-1');

    handoff.cancel();

    expect(h.cancel).not.toHaveBeenCalled();
  });

  it('grants the automatic code request once, and only for the attempt just created', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.begin('c-1', handlers());
    handoff.finish('att-1');

    expect(handoff.consumeCodeRequest('other')).toBe(false);
    expect(handoff.consumeCodeRequest('att-1')).toBe(true);
    expect(handoff.consumeCodeRequest('att-1')).toBe(false);
  });
});
