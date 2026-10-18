import { type Mock, describe, expect, it, vi } from 'vitest';

import { PracticalLaunchHandoff } from './practical-launch-handoff';

describe('PracticalLaunchHandoff', () => {
  const handlers = (): { retry: Mock<() => void>; leave: Mock<() => void> } => ({
    retry: vi.fn(),
    leave: vi.fn(),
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

  it('tells the starter once that the screen was left and forgets everything', () => {
    const handoff = new PracticalLaunchHandoff();
    const h = handlers();
    handoff.begin('c-1', h);

    handoff.leave();
    handoff.leave();

    expect(h.leave).toHaveBeenCalledTimes(1);
    expect(handoff.progress()).toBeNull();
  });

  it('does not notify the starter of a request that already finished', () => {
    const handoff = new PracticalLaunchHandoff();
    const h = handlers();
    handoff.begin('c-1', h);
    handoff.finish('att-1');

    handoff.leave();

    expect(h.leave).not.toHaveBeenCalled();
  });

  it('grants the automatic code request once, and only for the attempt just created', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.begin('c-1', handlers());
    handoff.finish('att-1');

    expect(handoff.consumeCodeRequest('other')).toBe(false);
    expect(handoff.consumeCodeRequest('att-1')).toBe(true);
    expect(handoff.consumeCodeRequest('att-1')).toBe(false);
  });

  it('follows another challenge when the gate names one', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.begin('c-1', handlers());

    handoff.rebind('c-2');

    expect(handoff.progress()?.challengeId).toBe('c-2');
  });

  it('keeps a late attempt until it is opened, then grants one automatic code request', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.announceLate({ attemptId: 'att-9', queryParams: { desafioId: 'c-1' } });
    expect(handoff.lateAttempt()?.attemptId).toBe('att-9');
    expect(handoff.consumeCodeRequest('att-9')).toBe(false);

    const taken = handoff.takeLate();

    expect(taken).toEqual({ attemptId: 'att-9', queryParams: { desafioId: 'c-1' } });
    expect(handoff.lateAttempt()).toBeNull();
    expect(handoff.consumeCodeRequest('att-9')).toBe(true);
    expect(handoff.takeLate()).toBeNull();
  });

  it('forgets a dismissed late attempt without asking for a code', () => {
    const handoff = new PracticalLaunchHandoff();
    handoff.announceLate({ attemptId: 'att-9', queryParams: {} });

    handoff.dismissLate();

    expect(handoff.lateAttempt()).toBeNull();
    expect(handoff.consumeCodeRequest('att-9')).toBe(false);
  });
});
