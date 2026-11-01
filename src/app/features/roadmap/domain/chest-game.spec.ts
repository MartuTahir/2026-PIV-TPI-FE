import { describe, expect, it } from 'vitest';
import { MockChestGame, CHEST_SYMBOLS, type ChestScope } from './chest-game';

const scope: ChestScope = {
  organization: 'org-a',
  studentId: 'student-a',
  courseId: 'course-a',
  islandId: 'island-a',
};

describe('memory chest session mock', () => {
  it('deals exactly two of each of the fourteen supplied symbols', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    const cards = await game.begin(scope, attempt.id);
    expect(cards).toHaveLength(28);
    expect(CHEST_SYMBOLS).toHaveLength(14);
    for (const symbol of CHEST_SYMBOLS)
      expect(cards.filter(card => card.symbol === symbol.id)).toHaveLength(2);
  });

  it('awards two simulated coins once, with no lives required', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    const cards = await game.begin(scope, attempt.id);
    const second = cards.findIndex((card, index) => index > 0 && card.symbol === cards[0].symbol);
    expect((await game.pick(scope, attempt.id, 0)).state).toBe('first');
    const result = await game.pick(scope, attempt.id, second);
    expect(result).toMatchObject({ state: 'won', awardedCoins: 2, sessionCoins: 2 });
    expect(await game.pick(scope, attempt.id, second)).toEqual(result);
  });

  it('ends on the first mismatch without allowing a third card or awarding coins', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    const cards = await game.begin(scope, attempt.id);
    const second = cards.findIndex(card => card.symbol !== cards[0].symbol);
    await game.pick(scope, attempt.id, 0);
    const result = await game.pick(scope, attempt.id, second);
    expect(result).toMatchObject({ state: 'lost', awardedCoins: 0, sessionCoins: 0 });
    expect(await game.pick(scope, attempt.id, 27)).toEqual(result);
  });

  it('ignores a repeated selection of the first card', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    await game.begin(scope, attempt.id);
    await game.pick(scope, attempt.id, 0);
    expect((await game.pick(scope, attempt.id, 0)).state).toBe('first');
  });

  it('isolates attempts and simulated balances by organization, student and course', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    for (const other of [
      { ...scope, organization: 'org-b' },
      { ...scope, studentId: 'student-b' },
      { ...scope, courseId: 'course-b' },
    ]) {
      await expect(game.begin(other, attempt.id)).rejects.toThrow();
      expect((await game.open(other)).sessionCoins).toBe(0);
    }
  });

  it('does not restart or reshuffle an already started attempt', async () => {
    const game = new MockChestGame();
    const attempt = await game.open(scope);
    expect(await game.begin(scope, attempt.id)).toEqual(await game.begin(scope, attempt.id));
    await expect(game.pick(scope, attempt.id, -1)).rejects.toThrow();
    await expect(game.pick(scope, attempt.id, 28)).rejects.toThrow();
  });
});
