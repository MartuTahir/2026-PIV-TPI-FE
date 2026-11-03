import { describe, expect, it } from 'vitest';
import { MockChestGame, CHEST_SYMBOLS } from './chest-game';

const courseId = 'course-a';

describe('matching chest backend-aligned mock', () => {
  it('deals exactly two of each of the fourteen symbols in preview cards', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    expect(attempt.cards).toHaveLength(28);
    expect(CHEST_SYMBOLS).toHaveLength(14);
    for (const symbol of CHEST_SYMBOLS) {
      expect(attempt.cards.filter(card => card.symbol === symbol.id)).toHaveLength(2);
    }
  });

  it('begins returning card_count without leaking card symbols', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    const start = await game.begin(courseId, attempt.attempt_id);
    expect(start).toEqual({ card_count: 28 });
  });

  it('awards confirmed reward on matching second pick and tracks balance', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await game.begin(courseId, attempt.attempt_id);

    // Pick first card
    const firstPick = await game.pick(courseId, attempt.attempt_id, 0);
    expect(firstPick.state).toBe('FIRST');
    expect(typeof firstPick.symbol).toBe('string');
    expect(firstPick.reward).toEqual({ status: 'NONE', amount: null });

    // Repeated pick of the first card remains FIRST
    expect((await game.pick(courseId, attempt.attempt_id, 0)).state).toBe('FIRST');

    // Find the matching card index by checking the underlying cards
    // or picking until match/mismatch
    // We can inspect attempt through picking or using internal map for test assertion
    const internalAttempt = (
      game as unknown as { attempts: Map<string, { cards: { symbol: string }[] }> }
    ).attempts.get(attempt.attempt_id)!;
    const secondIndex = internalAttempt.cards.findIndex(
      (card, idx) => idx > 0 && card.symbol === firstPick.symbol,
    );

    const winResult = await game.pick(courseId, attempt.attempt_id, secondIndex);
    expect(winResult.state).toBe('WON');
    expect(winResult.symbol).toBe(firstPick.symbol);
    expect(winResult.reward).toEqual({ status: 'CONFIRMED', amount: 2, balance_after: 2 });

    // Idempotent result on subsequent picks
    expect(await game.pick(courseId, attempt.attempt_id, secondIndex)).toEqual(winResult);
    expect(await game.pick(courseId, attempt.attempt_id, 1)).toEqual(winResult);

    // getAttempt returns state and reward
    const details = await game.getAttempt(courseId, attempt.attempt_id);
    expect(details).toEqual({ state: 'WON', reward: winResult.reward });
  });

  it('ends on mismatch without awarding coins', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await game.begin(courseId, attempt.attempt_id);

    const firstPick = await game.pick(courseId, attempt.attempt_id, 0);
    const internalAttempt = (
      game as unknown as { attempts: Map<string, { cards: { symbol: string }[] }> }
    ).attempts.get(attempt.attempt_id)!;
    const mismatchIndex = internalAttempt.cards.findIndex(card => card.symbol !== firstPick.symbol);

    const lossResult = await game.pick(courseId, attempt.attempt_id, mismatchIndex);
    expect(lossResult.state).toBe('LOST');
    expect(lossResult.reward).toEqual({ status: 'NONE', amount: null });

    // Idempotent
    expect(await game.pick(courseId, attempt.attempt_id, mismatchIndex)).toEqual(lossResult);
  });

  it('isolates attempts by courseId', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await expect(game.begin('other-course', attempt.attempt_id)).rejects.toThrow();
    await expect(game.pick('other-course', attempt.attempt_id, 0)).rejects.toThrow();
  });

  it('rejects pick before start or invalid index', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await expect(game.pick(courseId, attempt.attempt_id, 0)).rejects.toThrow();

    await game.begin(courseId, attempt.attempt_id);
    await expect(game.pick(courseId, attempt.attempt_id, -1)).rejects.toThrow();
    await expect(game.pick(courseId, attempt.attempt_id, 28)).rejects.toThrow();
  });
});
