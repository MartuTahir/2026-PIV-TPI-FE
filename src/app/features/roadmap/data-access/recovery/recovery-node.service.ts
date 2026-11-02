import { inject, Injectable, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ChallengePoolStore } from '../challenge-pool/challenge-pool.store';
import type { ChallengePoolItem } from '../challenge-pool/challenge-pool.models';
import { SaveFeedbackService } from '../feedback/save-feedback.service';
import { isEditableActivity } from '../roadmap/roadmap.models';
import type { NewActivity, Section } from '../roadmap/roadmap.models';
import { RoadmapStore } from '../roadmap/roadmap.store';

/** Longest node name the backend accepts; the challenge title is cut to it. */
const NAME_MAX = 80;

/** What the button did: it created nodes, it needs the teacher, or it is not ready yet. */
export type RecoveryCreationOutcome = 'created' | 'manual' | 'busy' | 'loading';

/**
 * Creates the recovery node every unit owes the course (v1.13). When the Motor catalog has
 * challenges, one is picked at random for each unit that has none, in a random position of the
 * unit, so the teacher can fix the whole roadmap in one click. Without challenges, the screen
 * opens the node editor of each unit in turn (`manual`).
 */
@Injectable()
export class RecoveryNodeService {
  private readonly store = inject(RoadmapStore);
  private readonly pool = inject(ChallengePoolStore);
  private readonly i18n = inject(I18nPort);
  private readonly feedback = inject(SaveFeedbackService);

  /** True while the nodes are being created: the button waits. */
  readonly creating = signal(false);

  /**
   * Creates one recovery node in every unit that lacks one.
   * @param random source of randomness, injectable for the specs
   * @param onDone called once the last creation settled
   * @returns what happened, so the screen can fall back to the editor when there are no challenges
   */
  createForMissingSections(
    random: () => number = Math.random,
    onDone?: () => void,
  ): RecoveryCreationOutcome {
    if (this.creating()) return 'busy';
    const units = [...this.store.sectionsMissingRecovery()];
    if (units.length === 0) return 'created';
    this.pool.enable();
    if (this.isLoading()) return 'loading';
    const challenges = this.readyChallenges();
    if (challenges.length === 0) return 'manual';

    this.creating.set(true);
    // One shuffled pass per unit: no challenge repeats while the catalog has enough of them.
    const bag = shuffleCopy(challenges, random);
    let cursor = 0;
    let created = 0;
    let failed = 0;
    const nextChallenge = (): ChallengePoolItem => {
      if (cursor >= bag.length) {
        cursor = 0;
        const again = shuffleCopy(challenges, random);
        bag.splice(0, bag.length, ...again);
      }
      return bag[cursor++];
    };
    const finish = (): void => {
      this.creating.set(false);
      if (created > 0)
        this.feedback.ok(this.i18n.t('recoveryRequired.created', { count: created }));
      if (failed > 0)
        this.feedback.error(this.i18n.t('recoveryRequired.createFailed', { count: failed }));
      onDone?.();
    };
    const step = (index: number): void => {
      if (index >= units.length) {
        finish();
        return;
      }
      const unit = units[index];
      this.store.addActivityAt(
        unit.id,
        recoveryNodeOf(nextChallenge(), unit, this.i18n.t('recoveryRequired.defaultName')),
        recoveryPositionOf(unit, random),
        () => {
          created++;
          step(index + 1);
        },
        () => {
          failed++;
          step(index + 1);
        },
      );
    };
    step(0);
    return 'created';
  }

  /** Challenges of both modalities that can be assigned right now, without duplicates. */
  private readyChallenges(): ChallengePoolItem[] {
    const catalog = this.pool.catalog();
    const all = [...catalog.PRACTICAL.challenges, ...catalog.THEORETICAL.challenges];
    const unique = new Map<string, ChallengePoolItem>();
    for (const challenge of all) unique.set(challenge.challengeId, challenge);
    return [...unique.values()];
  }

  private isLoading(): boolean {
    const catalog = this.pool.catalog();
    return catalog.PRACTICAL.status === 'loading' || catalog.THEORETICAL.status === 'loading';
  }
}

/** Copy of the list in random order, without mutating the catalog. */
export function shuffleCopy<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * A random place inside the unit: first, after one of its editable nodes, or last. Boundaries do
 * not count, because the backend keeps them at the ends.
 */
export function recoveryPositionOf(section: Section, random: () => number = Math.random): string {
  const nodes = section.activities.filter(isEditableActivity);
  if (nodes.length === 0) return '__end';
  const index = Math.min(nodes.length, Math.floor(random() * (nodes.length + 1)));
  if (index <= 0) return '__start';
  if (index >= nodes.length) return '__end';
  return nodes[index - 1].id;
}

/** The challenge title as node name, with a suffix when the unit already uses it. */
export function recoveryNameOf(title: string, section: Section, fallback: string): string {
  const base = (title.trim() || fallback).slice(0, NAME_MAX);
  const used = new Set(section.activities.map(activity => activity.name.trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let suffix = 2; suffix < 100; suffix++) {
    const candidate = `${base.slice(0, NAME_MAX - 4)} (${suffix})`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${base.slice(0, NAME_MAX - 4)} (2)`;
}

/** Recovery node for one unit, with the challenge it will open. */
export function recoveryNodeOf(
  challenge: ChallengePoolItem,
  section: Section,
  fallbackName: string,
): NewActivity {
  return {
    name: recoveryNameOf(challenge.title, section, fallbackName),
    type: challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
    isMandatory: true,
    challengeId: challenge.challengeId,
    livesPolicy: 'RECOVERY',
  };
}
