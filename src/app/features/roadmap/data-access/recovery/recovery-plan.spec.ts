import { describe, expect, it } from 'vitest';

import type { Section } from '../roadmap/roadmap.models';
import {
  decodeRecoveryPlan,
  encodeRecoveryPlan,
  recoveryPlanFor,
  recoveryTypeFor,
} from './recovery-plan';

const section = (
  id: string,
  types: readonly ('theoretical-challenge' | 'practical-challenge')[],
): Section => ({
  id,
  name: `Sección ${id}`,
  xpThreshold: 0,
  order: 1,
  activities: types.map((type, index) => ({
    id: `${id}-n${index + 1}`,
    name: `Nodo ${index + 1}`,
    type,
    isMandatory: true,
    positionX: 0,
    positionY: 0,
  })),
});

describe('recovery plan', () => {
  it('picks the only modality of the section', () => {
    expect(recoveryTypeFor(section('s1', ['theoretical-challenge']))).toBe('THEORETICAL');
    expect(recoveryTypeFor(section('s2', ['practical-challenge']))).toBe('PRACTICAL');
  });

  it('starts theoretical when the section has no challenge', () => {
    expect(recoveryTypeFor(section('s1', []))).toBe('THEORETICAL');
  });

  it('picks a random modality when the section has both', () => {
    const mixed = section('s1', ['theoretical-challenge', 'practical-challenge']);
    expect(recoveryTypeFor(mixed, () => 0.1)).toBe('THEORETICAL');
    expect(recoveryTypeFor(mixed, () => 0.9)).toBe('PRACTICAL');
  });

  it('builds one entry per section, in order', () => {
    const plan = recoveryPlanFor(
      [section('s1', ['practical-challenge']), section('s2', ['theoretical-challenge'])],
      () => 0.5,
    );
    expect(plan).toEqual([
      { sectionId: 's1', type: 'PRACTICAL' },
      { sectionId: 's2', type: 'THEORETICAL' },
    ]);
  });

  it('round-trips through the URL and drops malformed entries', () => {
    const encoded = encodeRecoveryPlan([
      { sectionId: 's1', type: 'PRACTICAL' },
      { sectionId: 's2', type: 'THEORETICAL' },
    ]);
    expect(encoded).toBe('s1:PRACTICAL,s2:THEORETICAL');
    expect(decodeRecoveryPlan(encoded)).toEqual([
      { sectionId: 's1', type: 'PRACTICAL' },
      { sectionId: 's2', type: 'THEORETICAL' },
    ]);
    expect(decodeRecoveryPlan('s1:PRACTICAL,bad,s2:UNKNOWN,s3:THEORETICAL')).toEqual([
      { sectionId: 's1', type: 'PRACTICAL' },
      { sectionId: 's3', type: 'THEORETICAL' },
    ]);
    expect(decodeRecoveryPlan(null)).toEqual([]);
  });
});
