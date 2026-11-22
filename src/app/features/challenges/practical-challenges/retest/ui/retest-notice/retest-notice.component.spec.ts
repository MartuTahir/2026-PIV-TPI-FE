import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { RetestBatch, RetestCandidate } from '../../data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../data-access/challenge-retest.service';
import { RetestNoticeComponent } from './retest-notice.component';

const outdatedCandidate = (attemptId: string): RetestCandidate => ({
  attemptId,
  studentId: 'student-1',
  gradingKind: 'ENGINE',
  courseCohortId: 'cohort-1',
  submittedSha: 'a'.repeat(40),
  testsShaUsed: null,
  currentQuality: 60,
  currentRevision: 1,
  outdated: true,
  eligible: true,
  skipReason: null,
  rubricOutdated: false,
});

describe('RetestNoticeComponent', () => {
  let fixture: ComponentFixture<RetestNoticeComponent>;
  let candidates: ReturnType<typeof vi.fn>;
  let watchOpenBatch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    candidates = vi.fn(() => of({ candidates: [outdatedCandidate('a1')] }));
    watchOpenBatch = vi.fn(() => of(null));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ChallengeRetestService, useValue: { candidates, watchOpenBatch } },
      ],
    });
  });

  function render(): string {
    fixture = TestBed.createComponent(RetestNoticeComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('says one outdated attempt in the singular and announces it politely', () => {
    const text = render();
    const region = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]');

    expect(text).toContain('1 intento entregado');
    expect(text).not.toContain('1 intentos');
    expect(region?.textContent).toContain('1 intento entregado');
  });

  it('says several outdated attempts in the plural', () => {
    candidates.mockReturnValue(
      of({ candidates: [outdatedCandidate('a1'), outdatedCandidate('a2')] }),
    );
    const text = render();

    expect(text).toContain('2 intentos entregados');
  });

  it('shows nothing without submitted attempts', () => {
    candidates.mockReturnValue(of({ candidates: [] }));
    const text = render();

    expect(text.trim()).toBe('');
    expect((fixture.nativeElement as HTMLElement).querySelector('a')).toBeNull();
  });

  it('hides the link while there are unsaved changes', () => {
    candidates.mockReturnValue(
      of({ candidates: [{ ...outdatedCandidate('a1'), outdated: false }] }),
    );
    render();
    expect((fixture.nativeElement as HTMLElement).querySelector('a')).not.toBeNull();

    fixture.componentRef.setInput('dirty', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('a')).toBeNull();
  });

  it('reads the candidates again after a save', () => {
    render();
    expect(candidates).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('revision', 1);
    fixture.detectChanges();
    expect(candidates).toHaveBeenCalledTimes(2);
  });

  it('says an open batch waits for the confirmation and leads to it, instead of the outdated count', () => {
    watchOpenBatch.mockReturnValue(of(readyBatch()));

    const text = render();
    const link = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="/challenges/practical/retest/challenge-1?batch=batch-1"]',
    );

    expect(text).toContain('La reevaluación terminó. Revisá las notas y confirmalas.');
    expect(text).not.toContain('1 intento entregado');
    expect(link?.textContent).toContain('Ver la reevaluación');
  });

  it('does not look for an open batch when the challenge has no submitted attempt', () => {
    candidates.mockReturnValue(of({ candidates: [] }));

    render();

    expect(watchOpenBatch).not.toHaveBeenCalled();
  });
});

function readyBatch(): RetestBatch {
  return {
    batchId: 'batch-1',
    challengeId: 'challenge-1',
    testsSha: 'c'.repeat(40),
    reason: 'Fixed case 3',
    llmPolicy: 'KEEP',
    rubricMode: 'PINNED',
    requestedByUserId: 'professor-1',
    requestedAt: '2026-10-30T12:00:00Z',
    confirmedByUserId: null,
    confirmedAt: null,
    summary: {
      total: 1,
      waiting: 0,
      running: 0,
      ready: 1,
      rising: 1,
      falling: 0,
      unchanged: 0,
      noLongerCompiling: 0,
      failed: 0,
      skipped: 0,
      firstGraded: 0,
      awaitingAi: 0,
      aiCalls: 0,
      finished: true,
    },
    items: [],
  };
}
