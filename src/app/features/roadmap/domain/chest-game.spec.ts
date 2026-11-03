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

  it('begins returning cardCount without leaking card symbols', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    const start = await game.begin(courseId, attempt.attemptId);
    expect(start).toEqual({ cardCount: 28 });
  });

  it('awards confirmed reward on matching second pick and tracks balance', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await game.begin(courseId, attempt.attemptId);

    const firstPick = await game.pick(courseId, attempt.attemptId, 0);
    expect(firstPick.state).toBe('FIRST');
    expect(typeof firstPick.symbol).toBe('string');
    expect(firstPick.reward).toEqual({ status: 'NONE', amount: null });

    expect((await game.pick(courseId, attempt.attemptId, 0)).state).toBe('FIRST');

    const internalAttempt = (
      game as unknown as { attempts: Map<string, { cards: { symbol: string }[] }> }
    ).attempts.get(attempt.attemptId)!;
    const secondIndex = internalAttempt.cards.findIndex(
      (card, idx) => idx > 0 && card.symbol === firstPick.symbol,
    );

    const winResult = await game.pick(courseId, attempt.attemptId, secondIndex);
    expect(winResult.state).toBe('WON');
    expect(winResult.symbol).toBe(firstPick.symbol);
    expect(winResult.reward).toEqual({ status: 'CONFIRMED', amount: 2, balanceAfter: 2 });

    expect(await game.pick(courseId, attempt.attemptId, secondIndex)).toEqual(winResult);
    expect(await game.pick(courseId, attempt.attemptId, 1)).toEqual(winResult);

    const details = await game.getAttempt(courseId, attempt.attemptId);
    expect(details).toEqual({ state: 'WON', reward: winResult.reward });
  });

  it('ends on mismatch without awarding coins', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await game.begin(courseId, attempt.attemptId);

    const firstPick = await game.pick(courseId, attempt.attemptId, 0);
    const internalAttempt = (
      game as unknown as { attempts: Map<string, { cards: { symbol: string }[] }> }
    ).attempts.get(attempt.attemptId)!;
    const mismatchIndex = internalAttempt.cards.findIndex(card => card.symbol !== firstPick.symbol);

    const lossResult = await game.pick(courseId, attempt.attemptId, mismatchIndex);
    expect(lossResult.state).toBe('LOST');
    expect(lossResult.reward).toEqual({ status: 'NONE', amount: null });

    expect(await game.pick(courseId, attempt.attemptId, mismatchIndex)).toEqual(lossResult);
  });

  it('isolates attempts by courseId', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await expect(game.begin('other-course', attempt.attemptId)).rejects.toThrow();
    await expect(game.pick('other-course', attempt.attemptId, 0)).rejects.toThrow();
  });

  it('rejects pick before start or invalid index', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(courseId);
    await expect(game.pick(courseId, attempt.attemptId, 0)).rejects.toThrow();

    await game.begin(courseId, attempt.attemptId);
    await expect(game.pick(courseId, attempt.attemptId, -1)).rejects.toThrow();
    await expect(game.pick(courseId, attempt.attemptId, 28)).rejects.toThrow();
  });
});
