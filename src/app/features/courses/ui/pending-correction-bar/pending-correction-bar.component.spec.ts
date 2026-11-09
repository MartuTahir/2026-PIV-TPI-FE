import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
  PendingScope,
} from '../../data-access/pending-corrections.service';
import { PendingCorrectionBarComponent } from './pending-correction-bar.component';

const attempt = (attemptId: string, over: Partial<PendingCorrection> = {}): PendingCorrection => ({
  attemptId,
  challengeId: 'c1',
  challengeTitle: 'Loops',
  contentType: 'PRACTICAL',
  studentId: 's1',
  studentName: 'Ana',
  attemptNumber: 1,
  submittedAt: null,
  ...over,
});

describe('PendingCorrectionBarComponent', () => {
  let fixture: ComponentFixture<PendingCorrectionBarComponent>;
  let answer: PendingCorrectionsResult;
  const load = vi.fn(() => of(answer));
  const scope: PendingScope = { cohortId: 'course-1', challenges: [], students: new Map() };

  const queue = (): PendingCorrectionQueue => TestBed.inject(PendingCorrectionQueue);
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const arrow = (label: string): HTMLButtonElement =>
    host().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const previous = (): HTMLButtonElement => arrow('Pendiente anterior');
  const next = (): HTMLButtonElement => arrow('Pendiente siguiente');

  /** Starts a walk over the given attempts and shows the bar for one of them. */
  const show = (ids: string[], current: string, items?: PendingCorrection[]): void => {
    const list = items ?? ids.map(id => attempt(id));
    answer = { items: list, failedChallenges: 0 };
    queue().start(scope, list);
    fixture.componentRef.setInput('attemptId', current);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    load.mockClear();
    await TestBed.configureTestingModule({
      imports: [PendingCorrectionBarComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PendingCorrectionsService, useValue: { load } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PendingCorrectionBarComponent);
  });

  it('shows nothing for an attempt that did not come from the queue', () => {
    show(['a1', 'a2'], 'not-in-the-queue');

    expect(host().querySelector('nav')).toBeNull();
  });

  it('says where the attempt stands in the pending list', () => {
    show(['a1', 'a2', 'a3'], 'a2');

    expect(text()).toContain('Pendiente 2 de 3');
    expect(host().querySelector('[role="status"]')?.textContent).toContain('Pendiente 2 de 3');
  });

  it('leaves the arrows without a destination marked as disabled but still focusable', () => {
    show(['a1', 'a2', 'a3'], 'a1');

    expect(previous().getAttribute('aria-disabled')).toBe('true');
    expect(previous().disabled).toBe(false);
    expect(next().getAttribute('aria-disabled')).toBeNull();

    show(['a1', 'a2', 'a3'], 'a3');

    expect(next().getAttribute('aria-disabled')).toBe('true');
    expect(previous().getAttribute('aria-disabled')).toBeNull();
  });

  it('opens the review of the neighbour in its own screen, keeping the course', () => {
    show(['a1', 'a2'], 'a1', [
      attempt('a1'),
      attempt('a2', { contentType: 'THEORETICAL', studentName: 'Beto' }),
    ]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    next().click();

    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/teacher/attempts', 'a2'], {
      queryParams: { cohortId: 'course-1' },
      state: { studentName: 'Beto' },
    });
  });

  it('goes nowhere when an arrow without destination is pressed', () => {
    show(['a1', 'a2'], 'a1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    previous().click();

    expect(navigate).not.toHaveBeenCalled();
  });

  it('reads what is pending again every time it shows an attempt of the walk', () => {
    show(['a1', 'a2'], 'a1');
    expect(load).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('attemptId', 'a2');
    fixture.detectChanges();

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('says the attempt was corrected, and the arrows keep the place it had', () => {
    show(['a1', 'a2', 'a3'], 'a2');
    expect(text()).toContain('Pendiente 2 de 3');

    // a2 was corrected: it is no longer pending.
    answer = { items: [attempt('a1'), attempt('a3')], failedChallenges: 0 };
    queue().refresh();
    fixture.detectChanges();

    expect(text()).toContain('Corregido · quedan 2 pendientes');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    next().click();
    expect(navigate.mock.lastCall?.[0]).toEqual(['/challenges/practical/attempts', 'a3', 'review']);
    previous().click();
    expect(navigate.mock.lastCall?.[0]).toEqual(['/challenges/practical/attempts', 'a1', 'review']);
  });

  it('says so when nothing is left to correct', () => {
    show(['a1'], 'a1');

    answer = { items: [], failedChallenges: 0 };
    queue().refresh();
    fixture.detectChanges();

    expect(text()).toContain('No quedan pendientes');
    expect(next().getAttribute('aria-disabled')).toBe('true');
    expect(previous().getAttribute('aria-disabled')).toBe('true');
  });

  it('leaves the walk: forgets the queue and goes back to the submissions of the course', () => {
    show(['a1', 'a2'], 'a1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const leave = Array.from(host().querySelectorAll('button')).find(button =>
      button.textContent?.includes('Salir de los pendientes'),
    );
    leave?.click();

    expect(queue().isMember('a1')).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/courses', 'course-1', 'grades', 'submissions']);
  });
});
