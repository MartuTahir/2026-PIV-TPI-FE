import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengePoolStore } from '../challenge-pool/challenge-pool.store';
import { emptyChallengePoolCatalog } from '../challenge-pool/challenge-pool.models';
import { SaveFeedbackService } from '../feedback/save-feedback.service';
import type { NewActivity, Section } from '../roadmap/roadmap.models';
import { RoadmapStore } from '../roadmap/roadmap.store';
import {
  RecoveryNodeService,
  recoveryNameOf,
  recoveryNodeOf,
  recoveryPositionOf,
  shuffleCopy,
} from './recovery-node.service';

const unit = (id: string, nodes = 0): Section => ({
  id,
  name: `Unidad ${id}`,
  xpThreshold: 0,
  order: 1,
  activities: Array.from({ length: nodes }, (_, index) => ({
    id: `${id}-n${index + 1}`,
    name: `Nodo ${index + 1}`,
    type: 'theory',
  })) as Section['activities'],
});

describe('recovery node helpers', () => {
  it('places the node first, after a node, or last, and never on a boundary', () => {
    const section = unit('u1', 2);

    expect(recoveryPositionOf(section, () => 0)).toBe('__start');
    expect(recoveryPositionOf(section, () => 0.6)).toBe('u1-n1');
    expect(recoveryPositionOf(section, () => 0.99)).toBe('__end');
  });

  it('uses the challenge title and adds a suffix when the unit already has it', () => {
    const section = unit('u1', 1);
    section.activities[0].name = 'Punteros';

    expect(recoveryNameOf('Punteros', section, 'Recuperación de vida')).toBe('Punteros (2)');
    expect(recoveryNameOf('Memoria', section, 'Recuperación de vida')).toBe('Memoria');
    expect(recoveryNameOf('   ', section, 'Recuperación de vida')).toBe('Recuperación de vida');
  });

  it('builds a recovery node of the challenge modality', () => {
    const node: NewActivity = recoveryNodeOf(
      {
        challengeId: 'c1',
        type: 'THEORETICAL',
        title: 'Quiz',
        difficulty: 'BASIC',
        authorId: 'a1',
      },
      unit('u1'),
      'Recuperación de vida',
    );

    expect(node).toMatchObject({
      name: 'Quiz',
      type: 'theoretical-challenge',
      livesPolicy: 'RECOVERY',
      challengeId: 'c1',
    });
  });

  it('shuffles a copy without touching the catalog', () => {
    const items = ['a', 'b', 'c'];
    const shuffled = shuffleCopy(items, () => 0.99);

    expect(items).toEqual(['a', 'b', 'c']);
    expect(shuffled.sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('RecoveryNodeService', () => {
  const missing = signal<readonly Section[]>([unit('u1', 1), unit('u2')]);
  const catalog = signal(emptyChallengePoolCatalog());
  const created: { unitId: string; node: NewActivity; position: string }[] = [];
  const feedback = { ok: vi.fn(), error: vi.fn() };
  let service: RecoveryNodeService;

  beforeEach(() => {
    created.length = 0;
    feedback.ok.mockClear();
    feedback.error.mockClear();
    missing.set([unit('u1', 1), unit('u2')]);
    catalog.set({
      PRACTICAL: {
        status: 'ready',
        challenges: [
          {
            challengeId: 'p1',
            type: 'PRACTICAL',
            title: 'Práctica 1',
            difficulty: 'MEDIUM',
            authorId: 'a1',
          },
          {
            challengeId: 'p2',
            type: 'PRACTICAL',
            title: 'Práctica 2',
            difficulty: 'MEDIUM',
            authorId: 'a1',
          },
        ],
      },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        RecoveryNodeService,
        {
          provide: RoadmapStore,
          useValue: {
            sectionsMissingRecovery: missing.asReadonly(),
            addActivityAt: (
              unitId: string,
              node: NewActivity,
              position: string,
              onOk?: () => void,
            ): void => {
              created.push({ unitId, node, position });
              onOk?.();
            },
          },
        },
        { provide: ChallengePoolStore, useValue: { catalog, enable: vi.fn() } },
        { provide: SaveFeedbackService, useValue: feedback },
      ],
    });
    service = TestBed.inject(RecoveryNodeService);
  });

  it('creates one node per unit without a recovery node, without repeating challenges', () => {
    const outcome = service.createForMissingSections(() => 0.5);

    expect(outcome).toBe('created');
    expect(created.map(entry => entry.unitId)).toEqual(['u1', 'u2']);
    expect(new Set(created.map(entry => entry.node.challengeId)).size).toBe(2);
    expect(created.every(entry => entry.node.livesPolicy === 'RECOVERY')).toBe(true);
    expect(feedback.ok).toHaveBeenCalledWith('Se crearon 2 nodos de recuperación');
  });

  it('asks the screen for the editor when the catalog has no challenge', () => {
    catalog.set({
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });

    const outcome = service.createForMissingSections();

    expect(outcome).toBe('manual');
    expect(created).toEqual([]);
  });

  it('does nothing while the catalog is still loading', () => {
    catalog.set({
      PRACTICAL: { status: 'loading', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });

    const outcome = service.createForMissingSections();

    expect(outcome).toBe('loading');
    expect(created).toEqual([]);
    // The screen waits for the catalog and runs the same click when it arrives.
    expect(feedback.error).not.toHaveBeenCalled();
  });
});
