import { describe, expect, it } from 'vitest';

import {
  clearPendingJob,
  PendingAuthoringJob,
  readPendingJob,
  savePendingJob,
} from './pending-job';

describe('pending request in this browser', () => {
  const job: PendingAuthoringJob = {
    kind: 'preflight',
    id: 'p1',
    rubricName: 'TP2',
    caseCount: 3,
    userPrompt: 'Armá una rúbrica',
    criteria: [{ name: 'Claridad', weight: 100, description: 'Explica con sus palabras.' }],
    templateId: '',
    startedAt: 1,
  };

  const memory = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };

  it('keeps one request per course', () => {
    const storage = memory();
    savePendingJob('c1', job, storage);
    expect(readPendingJob('c1', storage)).toEqual(job);
    expect(readPendingJob('c2', storage)).toBeNull();
    clearPendingJob('c1', storage);
    expect(readPendingJob('c1', storage)).toBeNull();
  });

  it('survives storage that throws or holds damaged data', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => savePendingJob('c1', job, broken)).not.toThrow();
    expect(readPendingJob('c1', broken)).toBeNull();
    expect(() => clearPendingJob('c1', broken)).not.toThrow();
    const storage = memory();
    storage.setItem('tpi.calibration.aiRequest.c1', '{"kind":"other"}');
    expect(readPendingJob('c1', storage)).toBeNull();
    expect(readPendingJob('c1', null)).toBeNull();
  });
});
