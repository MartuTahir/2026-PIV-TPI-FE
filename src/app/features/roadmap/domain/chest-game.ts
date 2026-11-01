export interface ChestScope {
  organization: string;
  studentId: string;
  courseId: string;
  islandId: string;
}
export interface ChestCard {
  id: string;
  symbol: string;
}
export interface ChestAttempt {
  id: string;
  cards: readonly ChestCard[];
  sessionCoins: number;
}
export interface ChestPick {
  state: 'first' | 'won' | 'lost';
  symbol: string;
  awardedCoins: number;
  sessionCoins: number;
}
/** Replace with HTTP when the backend owns attempt validation. */
export interface ChestGame {
  open(scope: ChestScope): Promise<ChestAttempt>;
  begin(scope: ChestScope, id: string): Promise<readonly ChestCard[]>;
  pick(scope: ChestScope, id: string, index: number): Promise<ChestPick>;
  close(scope: ChestScope, id: string): void;
}
const IMAGE_ROOT = 'assets/roadmap/chest/cards/';
export const CHEST_SYMBOLS = [
  { id: 'kotlin', name: 'Kotlin', image: IMAGE_ROOT + 'kotlin.svg' },
  { id: 'go', name: 'Go', image: IMAGE_ROOT + 'go.svg' },
  { id: 'typescript', name: 'TypeScript', image: IMAGE_ROOT + 'typescript.svg' },
  { id: 'javascript', name: 'JavaScript', image: IMAGE_ROOT + 'javascript.svg' },
  { id: 'csharp', name: 'C#', image: IMAGE_ROOT + 'csharp.svg' },
  { id: 'python', name: 'Python', image: IMAGE_ROOT + 'python.svg' },
  { id: 'sql', name: 'SQL', image: IMAGE_ROOT + 'sql.svg' },
  { id: 'php', name: 'PHP', image: IMAGE_ROOT + 'php.svg' },
  { id: 'rust', name: 'Rust', image: IMAGE_ROOT + 'rust.svg' },
  { id: 'neo4j', name: 'Neo4j', image: IMAGE_ROOT + 'neo4j.svg' },
  { id: 'mongodb', name: 'MongoDB', image: IMAGE_ROOT + 'mongodb.svg' },
  { id: 'java', name: 'Java', image: IMAGE_ROOT + 'java.svg' },
  { id: 'css', name: 'CSS', image: IMAGE_ROOT + 'css.webp' },
  { id: 'html', name: 'HTML', image: IMAGE_ROOT + 'html.webp' },
] as const;
/** Fisher–Yates; accepts a random source for deterministic checks. */
export function shuffleChestCards<T>(cards: readonly T[], random = Math.random): T[] {
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
interface StoredAttempt {
  scope: string;
  cards: readonly ChestCard[];
  started: boolean;
  first?: number;
  result?: ChestPick;
}
/** Session-only simulation. Never writes Accounting, storage or challenge events.
 * Guards model the future contract; client-side simulation is not anti-cheat protection. */
export class MockChestGame implements ChestGame {
  private readonly attempts = new Map<string, StoredAttempt>();
  private readonly balances = new Map<string, number>();
  async open(scope: ChestScope): Promise<ChestAttempt> {
    await Promise.resolve();
    if (Object.values(scope).some(value => !value)) throw new Error('Missing chest scope');
    const id = crypto.randomUUID();
    const cards = CHEST_SYMBOLS.flatMap(symbol =>
      [0, 1].map(copy => ({ id: `${symbol.id}-${copy}`, symbol: symbol.id })),
    );
    this.attempts.set(id, { scope: JSON.stringify(scope), cards, started: false });
    return { id, cards: cards.map(card => ({ ...card })), sessionCoins: this.balance(scope) };
  }
  async begin(scope: ChestScope, id: string): Promise<readonly ChestCard[]> {
    await Promise.resolve();
    const attempt = this.attempt(scope, id);
    if (!attempt.started) {
      attempt.cards = shuffleChestCards(attempt.cards);
      attempt.started = true;
    }
    return attempt.cards.map(card => ({ ...card }));
  }
  async pick(scope: ChestScope, id: string, index: number): Promise<ChestPick> {
    await Promise.resolve();
    const attempt = this.attempt(scope, id);
    if (!Number.isInteger(index) || index < 0 || index >= attempt.cards.length || !attempt.started)
      throw new Error('Invalid chest selection');
    if (attempt.result) return { ...attempt.result };
    const symbol = attempt.cards[index].symbol;
    if (attempt.first === undefined || attempt.first === index) {
      attempt.first = index;
      return { state: 'first', symbol, awardedCoins: 0, sessionCoins: this.balance(scope) };
    }
    const won = attempt.cards[attempt.first].symbol === symbol;
    const awardedCoins = won ? 2 : 0;
    const sessionCoins = this.balance(scope) + awardedCoins;
    this.balances.set(this.accountKey(scope), sessionCoins);
    attempt.result = { state: won ? 'won' : 'lost', symbol, awardedCoins, sessionCoins };
    return { ...attempt.result };
  }
  close(scope: ChestScope, id: string): void {
    this.attempt(scope, id);
    this.attempts.delete(id);
  }
  private attempt(scope: ChestScope, id: string): StoredAttempt {
    const attempt = this.attempts.get(id);
    if (attempt?.scope !== JSON.stringify(scope)) throw new Error('Unknown chest attempt');
    return attempt;
  }
  private accountKey(scope: ChestScope): string {
    return JSON.stringify([scope.organization, scope.studentId, scope.courseId]);
  }
  private balance(scope: ChestScope): number {
    return this.balances.get(this.accountKey(scope)) ?? 0;
  }
}
