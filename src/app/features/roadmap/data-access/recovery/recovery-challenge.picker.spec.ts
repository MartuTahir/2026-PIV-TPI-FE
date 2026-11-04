import { describe, expect, it } from 'vitest';

import type { Activity, NodeType, Section } from '../roadmap/roadmap.models';
import {
  RecoveryChallengePicker,
  type RecoveryPoolRequest,
  passedChallengesOf,
  recoveryPoolOf,
} from './recovery-challenge.picker';

function node(id: string, type: NodeType, challengeId?: string): Activity {
  return {
    id,
    name: `Nodo ${id}`,
    type,
    isMandatory: true,
    positionX: 0,
    positionY: 0,
    ...(challengeId ? { challengeId } : {}),
  };
}

function unit(id: string, activities: Activity[]): Section {
  return { id, name: id, xpThreshold: 0, order: 1, activities, biome: 'Forest' };
}

const ROADMAP: Section[] = [
  unit('u1', [
    node('normal-1', 'practical-challenge', 'cha-1'),
    node('reading', 'theory'),
    node('recovery', 'practical-challenge', 'cha-recovery'),
    node('normal-2', 'practical-challenge', 'cha-2'),
  ]),
  unit('u2', [node('quiz', 'theoretical-challenge', 'cha-quiz')]),
];

describe('recoveryPoolOf', () => {
  it('collects the challenges the roadmap links, of the node modality and without repeats', () => {
    const withDuplicate = [...ROADMAP, unit('u3', [node('dup', 'practical-challenge', 'cha-1')])];

    expect(recoveryPoolOf(withDuplicate, 'practical-challenge')).toEqual([
      'cha-1',
      'cha-recovery',
      'cha-2',
    ]);
    expect(recoveryPoolOf(ROADMAP, 'theoretical-challenge')).toEqual(['cha-quiz']);
  });

  it('is empty when no node of that modality links a challenge', () => {
    expect(
      recoveryPoolOf([unit('u1', [node('reading', 'theory')])], 'practical-challenge'),
    ).toEqual([]);
  });
});

describe('passedChallengesOf', () => {
  it('reads the challenge of every completed node', () => {
    const passed = passedChallengesOf(ROADMAP, new Set(['normal-1', 'quiz']));

    expect([...passed].sort()).toEqual(['cha-1', 'cha-quiz']);
  });
});

describe('RecoveryChallengePicker', () => {
  const request = (nodeId = 'recovery', studentId = 'student-1'): RecoveryPoolRequest => ({
    studentId,
    courseId: 'course-1',
    nodeId,
    nodeType: 'practical-challenge' as const,
    sections: ROADMAP,
    completedNodeIds: new Set<string>(),
  });

  it('skips the challenges the student already passed', () => {
    const picker = new RecoveryChallengePicker();
    const completed = new Set(['normal-1', 'normal-2']);

    const picked = picker.pick({ ...request(), completedNodeIds: completed });

    expect(picked).toBe('cha-recovery');
  });

  it('rotates to a different challenge on every attempt', () => {
    const picker = new RecoveryChallengePicker();

    const first = picker.pick(request());
    const second = picker.pick(request());
    const third = picker.pick(request());

    expect(new Set([first, second, third]).size).toBe(3);
  });

  it('starts each student on a different challenge', () => {
    const picker = new RecoveryChallengePicker();

    const mine = picker.pick(request('recovery', 'student-1'));
    const other = picker.pick(request('recovery', 'student-2'));

    expect(mine).not.toBe(other);
  });

  it('keeps a rotation per recovery node', () => {
    const picker = new RecoveryChallengePicker();

    picker.pick(request('recovery-a'));
    picker.pick(request('recovery-a'));
    const firstOfOther = picker.pick(request('recovery-b'));

    expect(firstOfOther).toBeDefined();
  });

  it('repeats a passed challenge only when the whole pool was passed', () => {
    const picker = new RecoveryChallengePicker();
    const all = new Set(['normal-1', 'recovery', 'normal-2', 'quiz']);

    const picked = picker.pick({ ...request(), completedNodeIds: all });

    expect(['cha-1', 'cha-recovery', 'cha-2']).toContain(picked);
  });

  it('answers null when the roadmap links no challenge of the modality', () => {
    const picker = new RecoveryChallengePicker();

    const picked = picker.pick({ ...request(), nodeType: 'theoretical-challenge', sections: [] });

    expect(picked).toBeNull();
  });

  it('forgets the rotation on reset', () => {
    const picker = new RecoveryChallengePicker();
    const first = picker.pick(request());
    picker.reset();

    expect(picker.pick(request())).toBe(first);
  });
});
