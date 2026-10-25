import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { expect, vi } from 'vitest';

import { CourseAiConsumptionService } from './course-ai-consumption.service';
import { CourseAiTopUpRun, CourseAiTopUpRunStore } from './course-ai-top-up-run.store';

interface Command {
  studentId: string;
  key: string;
}

interface Outcome {
  studentId: string;
  success: boolean;
}

describe('CourseAiTopUpRunStore', () => {
  let calls: { cohortId: string; commands: Command[]; amount: string; reason: string }[];
  let responses: Subject<Outcome[]>[];
  let store: CourseAiTopUpRunStore;

  beforeEach(() => {
    calls = [];
    responses = [];
    const service = {
      topUpAll: vi.fn(
        (cohortId: string, commands: readonly Command[], amount: string, reason: string) => {
          calls.push({ cohortId, commands: [...commands], amount, reason });
          const response = new Subject<Outcome[]>();
          responses.push(response);
          return response;
        },
      ),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: CourseAiConsumptionService, useValue: service }],
    });
    store = TestBed.inject(CourseAiTopUpRunStore);
  });

  function answer(outcomes: Outcome[], index = responses.length - 1): void {
    responses[index].next(outcomes);
    responses[index].complete();
  }

  it('has no run and nothing in flight for a cohort it never saw', () => {
    expect(store.runFor('c1')).toBeNull();
    expect(store.runFor(undefined)).toBeNull();
    expect(store.isRunning('c1')).toBe(false);
    expect(store.isRunning(undefined)).toBe(false);
  });

  it('credits every student with a key of their own', () => {
    store.execute('c1', '10', ['s1', 's2'], 'Bonus');

    expect(calls).toHaveLength(1);
    expect(calls[0].amount).toBe('10');
    expect(calls[0].reason).toBe('Bonus');
    expect(calls[0].commands.map(command => command.studentId)).toEqual(['s1', 's2']);
    expect(new Set(calls[0].commands.map(command => command.key)).size).toBe(2);
    expect(store.isRunning('c1')).toBe(true);
  });

  it('forgets the run once every student is confirmed', () => {
    const results: (CourseAiTopUpRun | null)[] = [];
    store.execute('c1', '10', ['s1', 's2'], 'Bonus').subscribe(run => results.push(run));

    answer([
      { studentId: 's1', success: true },
      { studentId: 's2', success: true },
    ]);

    expect(results).toEqual([null]);
    expect(store.runFor('c1')).toBeNull();
    expect(store.isRunning('c1')).toBe(false);
  });

  it('keeps the students that failed, with the same keys, to resume later', () => {
    store.execute('c1', '10', ['s1', 's2'], 'Bonus').subscribe();
    const firstKeys = new Map(calls[0].commands.map(command => [command.studentId, command.key]));

    answer([
      { studentId: 's1', success: true },
      { studentId: 's2', success: false },
    ]);

    const run = store.runFor('c1');
    expect(run?.completed.has('s1')).toBe(true);
    expect(run?.completed.has('s2')).toBe(false);

    store.execute('c1', '10', ['s1', 's2'], 'Bonus');

    expect(calls[1].commands).toEqual([{ studentId: 's2', key: firstKeys.get('s2') }]);
  });

  it('starts over with new keys when the amount changes', () => {
    store.execute('c1', '10', ['s1', 's2'], 'Bonus').subscribe();
    const firstKey = calls[0].commands[0].key;
    answer([{ studentId: 's1', success: false }]);

    store.execute('c1', '20', ['s1'], 'Bonus');

    expect(calls[1].amount).toBe('20');
    expect(calls[1].commands).toHaveLength(1);
    expect(calls[1].commands[0].key).not.toBe(firstKey);
  });

  it('drops a pending student who left the roster, keeping the confirmed ones', () => {
    store.execute('c1', '10', ['s1', 's2', 's3'], 'Bonus').subscribe();
    answer([{ studentId: 's1', success: true }]);

    store.execute('c1', '10', ['s2'], 'Bonus');

    expect(calls[1].commands.map(command => command.studentId)).toEqual(['s2']);
    expect(store.runFor('c1')?.keys.has('s1')).toBe(true);
    expect(store.runFor('c1')?.keys.has('s3')).toBe(false);
  });

  it('does not start a second run while one is in flight for the cohort', () => {
    const first = store.execute('c1', '10', ['s1'], 'Bonus');
    const second = store.execute('c1', '10', ['s1'], 'Bonus');

    expect(second).toBe(first);
    expect(calls).toHaveLength(1);
  });

  it('keeps each cohort apart', () => {
    store.execute('c1', '10', ['s1'], 'Bonus');
    store.execute('c2', '5', ['s9'], 'Bonus');

    expect(calls.map(call => call.cohortId)).toEqual(['c1', 'c2']);
    expect(store.isRunning('c1')).toBe(true);
    expect(store.isRunning('c2')).toBe(true);
  });

  it('reports a failure of the whole request and frees the cohort', () => {
    let failure: unknown;
    store.execute('c1', '10', ['s1'], 'Bonus').subscribe({
      error: (error: unknown) => {
        failure = error;
      },
    });

    responses[0].error(new Error('down'));

    expect(failure).toEqual(new Error('down'));
    expect(store.isRunning('c1')).toBe(false);
    expect(store.runFor('c1')).not.toBeNull();
  });

  it('discards a pending run only when nothing is in flight', () => {
    store.execute('c1', '10', ['s1'], 'Bonus').subscribe();

    store.discard('c1');
    expect(store.runFor('c1')).not.toBeNull();

    answer([{ studentId: 's1', success: false }]);
    store.discard('c1');
    expect(store.runFor('c1')).toBeNull();
  });
});
