import { Injectable, signal } from '@angular/core';

import { ChallengeType } from './practical-challenges.models';

/** Types solved in the browser or in their own screen, never with the launch wizard. */
const NOT_LAUNCHED: ReadonlySet<string> = new Set([
  ChallengeType.BugHunting,
  ChallengeType.CodeCompletion,
  ChallengeType.SqlQuery,
  ChallengeType.SokobanCodeGates,
]);

/**
 * Whether a challenge type opens the launch wizard (the desktop or macOS app).
 * @param type challenge type, as the practical service names it
 * @returns true when the attempt is launched in the app
 */
export const opensLaunchWizard = (type: string | null | undefined): boolean =>
  !!type && !NOT_LAUNCHED.has(type);

/**
 * The level of the launch wizard each challenge was left on, so one flow (the introduction, the
 * screen shown while the attempt is created and the attempt itself) reads as a single wizard: the
 * next screen opens where the student was. It lives in memory only; a reload starts over, which
 * is harmless because every level can be reached again from the wizard.
 */
@Injectable({ providedIn: 'root' })
export class LaunchWizardProgressService {
  private readonly stages = new Map<string, number>();
  /** Challenges the preparing screen read as launched in the app, in this session. */
  private readonly launched = signal<ReadonlySet<string>>(new Set());

  /**
   * Remembers that a challenge opens the launch wizard, so its attempt screen can show the
   * wizard at once instead of reading the attempt again to find out.
   * @param challengeId challenge the preparing screen read
   */
  markLaunched(challengeId: string): void {
    if (!this.launched().has(challengeId)) {
      this.launched.update(ids => new Set([...ids, challengeId]));
    }
  }

  /**
   * Whether a challenge is known to open the launch wizard.
   * @param challengeId challenge of the flow
   * @returns true once its preparing screen read it as launched in the app
   */
  isLaunched(challengeId: string | null | undefined): boolean {
    return !!challengeId && this.launched().has(challengeId);
  }

  /**
   * The level a challenge was left on.
   * @param challengeId challenge of the flow
   * @returns the stage, or null when the student did not move in this session
   */
  stage(challengeId: string | null | undefined): number | null {
    return challengeId ? (this.stages.get(challengeId) ?? null) : null;
  }

  /**
   * Remembers the level the student moved to.
   * @param challengeId challenge of the flow
   * @param stage stage the wizard shows now
   */
  save(challengeId: string | null | undefined, stage: number): void {
    if (challengeId) {
      this.stages.set(challengeId, stage);
    }
  }
}
