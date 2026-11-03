export interface ChestCard {
  id: string;
  symbol: string;
}

export type ChestAttemptState = 'FIRST' | 'WON' | 'LOST';

export type ChestRewardStatus = 'NONE' | 'PENDING' | 'CONFIRMED' | 'FAILED';

export interface ChestReward {
  status: ChestRewardStatus;
  amount?: number | null;
  balance_after?: number;
}

export interface ChestAttempt {
  attempt_id: string;
  cards: readonly ChestCard[];
}

export interface ChestStartResult {
  card_count: number;
}

export interface ChestPickResult {
  state: ChestAttemptState;
  symbol: string;
  reward: ChestReward;
}

export interface ChestAttemptDetails {
  state: ChestAttemptState;
  reward: ChestReward;
}

export interface CourseChestConfig {
  enabled: boolean;
  reward_coins: number;
  cooldown_hours: number;
  jitter_percent: number;
  expiration_hours: number | null;
}

export interface StudentChestStatus {
  enabled: boolean;
  reward_coins: number;
  available: boolean;
  cooldown_remaining_seconds: number;
  next_available_at: string | null;
  expires_at: string | null;
}

/** Replace with HTTP when the backend routes in tpi-roadmap are deployed. */
export interface ChestGame {
  open(courseId: string): Promise<ChestAttempt>;
  begin(courseId: string, attemptId: string): Promise<ChestStartResult>;
  pick(courseId: string, attemptId: string, index: number): Promise<ChestPickResult>;
  getAttempt(courseId: string, attemptId: string): Promise<ChestAttemptDetails>;
  getStatus(courseId: string): Promise<StudentChestStatus>;
  close(courseId: string, attemptId: string): void;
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
  courseId: string;
  cards: readonly ChestCard[];
  started: boolean;
  first?: number;
  result?: ChestPickResult;
  reward: ChestReward;
}

/** In-memory simulation matching the tpi-roadmap chest contract.
 * Guards model the backend contract; student and organization are extracted from the token on the server. */
export class MockChestGame implements ChestGame {
  private readonly attempts = new Map<string, StoredAttempt>();
  private readonly balances = new Map<string, number>();

  async open(courseId: string): Promise<ChestAttempt> {
    await Promise.resolve();
    if (!courseId) throw new Error('Missing courseId');
    const attempt_id = crypto.randomUUID();
    const cards = CHEST_SYMBOLS.flatMap(symbol =>
      [0, 1].map(copy => ({ id: `${symbol.id}-${copy}`, symbol: symbol.id })),
    );
    this.attempts.set(attempt_id, {
      courseId,
      cards,
      started: false,
      reward: { status: 'NONE', amount: null },
    });
    return { attempt_id, cards: cards.map(card => ({ ...card })) };
  }

  async begin(courseId: string, attemptId: string): Promise<ChestStartResult> {
    await Promise.resolve();
    const attempt = this.attempt(courseId, attemptId);
    if (!attempt.started) {
      attempt.cards = shuffleChestCards(attempt.cards);
      attempt.started = true;
    }
    return { card_count: attempt.cards.length };
  }

  async pick(courseId: string, attemptId: string, index: number): Promise<ChestPickResult> {
    await Promise.resolve();
    const attempt = this.attempt(courseId, attemptId);
    if (!Number.isInteger(index) || index < 0 || index >= attempt.cards.length || !attempt.started)
      throw new Error('Invalid chest selection');
    if (attempt.result) return { ...attempt.result };

    const symbol = attempt.cards[index].symbol;
    if (attempt.first === undefined || attempt.first === index) {
      attempt.first = index;
      return { state: 'FIRST', symbol, reward: { status: 'NONE', amount: null } };
    }

    const won = attempt.cards[attempt.first].symbol === symbol;
    if (won) {
      const amount = 2;
      const current = this.balances.get(courseId) ?? 0;
      const balance_after = current + amount;
      this.balances.set(courseId, balance_after);
      attempt.reward = { status: 'CONFIRMED', amount, balance_after };
      attempt.result = { state: 'WON', symbol, reward: attempt.reward };
    } else {
      attempt.reward = { status: 'NONE', amount: null };
      attempt.result = { state: 'LOST', symbol, reward: attempt.reward };
    }
    return { ...attempt.result };
  }

  async getAttempt(courseId: string, attemptId: string): Promise<ChestAttemptDetails> {
    await Promise.resolve();
    const attempt = this.attempt(courseId, attemptId);
    return {
      state: attempt.result ? attempt.result.state : 'FIRST',
      reward: attempt.reward,
    };
  }

  close(courseId: string, attemptId: string): void {
    const attempt = this.attempts.get(attemptId);
    if (attempt?.courseId === courseId) {
      this.attempts.delete(attemptId);
    }
  }

  async getStatus(_courseId: string): Promise<StudentChestStatus> {
    await Promise.resolve();
    return {
      enabled: true,
      reward_coins: 2,
      available: true,
      cooldown_remaining_seconds: 0,
      next_available_at: null,
      expires_at: null,
    };
  }

  /** Testing helper to simulate a pending reward state. */
  simulatePendingReward(attemptId: string): void {
    const attempt = this.attempts.get(attemptId);
    if (attempt) {
      attempt.reward = { status: 'PENDING', amount: 2 };
      if (attempt.result) attempt.result.reward = attempt.reward;
    }
  }

  /** Testing helper to simulate a confirmed reward state after pending. */
  simulateConfirmedReward(attemptId: string, balance?: number): void {
    const attempt = this.attempts.get(attemptId);
    if (attempt) {
      const balance_after = balance ?? this.balances.get(attempt.courseId) ?? 0;
      attempt.reward = { status: 'CONFIRMED', amount: 2, balance_after };
      if (attempt.result) attempt.result.reward = attempt.reward;
    }
  }

  /** Testing helper to simulate a failed reward state. */
  simulateFailedReward(attemptId: string): void {
    const attempt = this.attempts.get(attemptId);
    if (attempt) {
      attempt.reward = { status: 'FAILED', amount: null };
      if (attempt.result) attempt.result.reward = attempt.reward;
    }
  }

  private attempt(courseId: string, id: string): StoredAttempt {
    const attempt = this.attempts.get(id);
    if (attempt?.courseId !== courseId) throw new Error('Unknown chest attempt');
    return attempt;
  }
}
