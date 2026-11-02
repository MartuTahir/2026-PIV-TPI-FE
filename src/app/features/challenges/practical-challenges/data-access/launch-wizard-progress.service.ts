import { Injectable } from '@angular/core';

/**
 * The level of the launch wizard each challenge was left on, so one flow (the introduction, the
 * screen shown while the attempt is created and the attempt itself) reads as a single wizard: the
 * next screen opens where the student was. It lives in memory only; a reload starts over, which
 * is harmless because every level can be reached again from the wizard.
 */
@Injectable({ providedIn: 'root' })
export class LaunchWizardProgressService {
  private readonly stages = new Map<string, number>();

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
