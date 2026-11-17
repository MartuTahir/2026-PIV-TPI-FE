import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { RoadmapStore } from '../roadmap/roadmap.store';
import { RecoveryEventsService } from './recovery-events.service';
import type { RecoveryJob, RecoveryPool } from './recovery.models';
import { RecoveryService } from './recovery.service';
import { RecoveryStore } from './recovery.store';

const POOL: RecoveryPool = { jobs: [], rotation: [], candidates: [] } as unknown as RecoveryPool;

/** What the adapter throws: the technical text and the backend's `detail` must never reach a teacher. */
function backendFailure(): Error {
  return Object.assign(new Error('Roadmap listRecoveryJobs failed: 500 Internal Server Error'), {
    status: 500,
    detail: 'NullPointerException en RecoveryJobService',
  });
}

describe('RecoveryStore — failures reach the teacher', () => {
  const pool = vi.fn<(sectionId: string) => Observable<RecoveryPool>>();
  const cancel = vi.fn<(jobId: string) => Observable<RecoveryJob>>();
  let store: RecoveryStore;
  let fallback: string;

  beforeEach(() => {
    pool.mockReset().mockReturnValue(of(POOL));
    cancel.mockReset().mockReturnValue(of({ id: 'job-1', sectionId: 'section-1' } as RecoveryJob));
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        RecoveryStore,
        {
          provide: RoadmapStore,
          useValue: { courseCohortId: signal(''), reload: vi.fn(), refreshProgress: vi.fn() },
        },
        { provide: RecoveryService, useValue: { pool, cancel, listJobs: vi.fn(() => of([])) } },
        { provide: RecoveryEventsService, useValue: { connect: vi.fn(), disconnect: vi.fn() } },
        { provide: ToastService, useValue: { error: vi.fn(), show: vi.fn() } },
      ],
    });
    store = TestBed.inject(RecoveryStore);
    fallback = TestBed.inject(I18nPort).t('recovery.genericError');
  });

  it('turns a failed pool read into the translated message, not the backend text', () => {
    pool.mockReturnValue(throwError(backendFailure));

    store.loadPool('section-1');

    expect(store.error()).toContain(fallback);
    expect(store.error()).not.toContain('NullPointerException');
    expect(store.error()).not.toContain('Roadmap listRecoveryJobs');
    expect(store.poolFor('section-1')).toBeUndefined();
  });

  it('turns a failed action into the same translated message', () => {
    cancel.mockReturnValue(throwError(backendFailure));

    store.cancel('job-1');

    expect(store.error()).toContain(fallback);
    expect(store.error()).not.toContain('NullPointerException');
  });

  it('clears the error when the next read or action starts', () => {
    pool.mockReturnValueOnce(throwError(backendFailure));
    store.loadPool('section-1');
    expect(store.error()).not.toBeNull();

    store.loadPool('section-1');

    expect(store.error()).toBeNull();
    expect(store.poolFor('section-1')).toBe(POOL);

    cancel.mockReturnValueOnce(throwError(backendFailure));
    store.cancel('job-1');
    expect(store.error()).not.toBeNull();

    store.cancel('job-1');
    expect(store.error()).toBeNull();
  });
});
