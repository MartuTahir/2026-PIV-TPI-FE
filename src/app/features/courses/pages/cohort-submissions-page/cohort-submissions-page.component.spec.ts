import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { GradebookSnapshot } from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
} from '../../data-access/pending-corrections.service';
import type {
  PracticalIntegritySummary,
  TheorySubmissionsSummary,
} from '../../data-access/submissions-summary.models';
import { CohortSubmissionsPageComponent } from './cohort-submissions-page.component';

const pendingAttempt = (over: Partial<PendingCorrection> = {}): PendingCorrection => ({
  attemptId: 'att-1',
  challengeId: 'c2',
  challengeTitle: 'Theory quiz',
  contentType: 'THEORETICAL',
  studentId: 'a',
  studentName: 'Ana',
  attemptNumber: 1,
  submittedAt: '2026-11-01T10:00:00Z',
  ...over,
});

const snapshot = (): GradebookSnapshot => ({
  columns: [
    {
      challengeId: 'c1',
      title: 'Loops TP',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
      approvalThreshold: null,
      contentType: 'PRACTICAL',
    },
    {
      challengeId: 'c2',
      title: 'Theory quiz',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
      approvalThreshold: null,
      contentType: 'THEORETICAL',
    },
  ],
  students: [
    { userId: 'a', fullName: 'Ana', studentNumber: null, groupIds: [] },
    { userId: 'b', fullName: 'Beto', studentNumber: null, groupIds: [] },
  ],
  matrix: {
    courseId: 'cohort-1',
    calculatedAt: null,
    rule: 'AVERAGE_MANDATORY',
    approvalThreshold: 60,
    challenges: [],
    rows: [
      {
        studentId: 'a',
        status: 'IN_PROGRESS',
        finalScore: null,
        cells: [
          {
            challengeId: 'c2',
            countedScore: null,
            countedAttemptId: null,
            verdict: null,
            status: 'IN_PROGRESS',
            attemptsUsed: 1,
            pendingCorrection: true,
          },
        ],
      },
    ],
  },
});

describe('CohortSubmissionsPageComponent', () => {
  let fixture: ComponentFixture<CohortSubmissionsPageComponent>;
  const value = signal<GradebookSnapshot | undefined>(undefined);
  const status = signal<'loading' | 'resolved' | 'error'>('loading');
  const reload = vi.fn();
  const pendingResult = signal<PendingCorrectionsResult>({ items: [] });
  const load = vi.fn((_scope: unknown) => of(pendingResult()));
  let granted = new Set<string>();

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    value.set(undefined);
    status.set('loading');
    reload.mockReset();
    load.mockClear();
    pendingResult.set({ items: [pendingAttempt()] });
    granted = new Set(['readTheoreticalChallenges', 'viewAttemptEvidence']);
    await TestBed.configureTestingModule({
      imports: [CohortSubmissionsPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
        { provide: PendingCorrectionsService, useValue: { load } },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => granted.has(capability) },
        },
        {
          provide: CohortGradesService,
          useValue: {
            gradebook: (): object => ({
              hasValue: (): boolean => value() !== undefined,
              value,
              status,
              reload,
            }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSubmissionsPageComponent);
  });

  it('lists every challenge with its counts, the one with pending corrections first', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const rows = fixture.componentInstance.tableRows();
    expect(rows.map(row => row['id'])).toEqual(['c2', 'c1']);
    expect(rows).toEqual([
      { id: 'c2', challenge: 'Theory quiz', type: 'Teórico', submitted: 1, passed: 0 },
      { id: 'c1', challenge: 'Loops TP', type: 'Práctico', submitted: 0, passed: 0 },
    ]);
    expect(text()).toContain('Entregas');
    expect(text()).toContain('Loops TP');
  });

  const http = (): HttpTestingController => TestBed.inject(HttpTestingController);

  const theory = (over: Partial<TheorySubmissionsSummary> = {}): TheorySubmissionsSummary => ({
    courseCohortId: 'cohort-1',
    generatedAt: '2026-11-22T10:00:00Z',
    totals: { openAppeals: 1, openAlerts: 2 },
    challenges: {
      content: [{ challengeId: 'c2', openAppeals: 1, openAlerts: 2 }],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    },
    ...over,
  });

  const practical = (over: Partial<PracticalIntegritySummary> = {}): PracticalIntegritySummary => ({
    courseId: 'cohort-1',
    generatedAt: '2026-11-22T10:00:00Z',
    totals: { attemptsWithSimilarityAlert: 1 },
    nextCursor: null,
    challenges: [{ challengeId: 'c1', attemptsWithSimilarityAlert: 1 }],
    ...over,
  });

  const THEORY_URL = '/theoretical-challenge/courses/cohort-1/submissions-summary';
  const PRACTICAL_URL = '/practical-challenge/courses/cohort-1/attempts/integrity/summary';

  /** Answers the summaries waiting to be read: a body, an error, or nothing for one not expected. */
  const answer = async (bodies: {
    theory?: TheorySubmissionsSummary | 'error';
    practical?: PracticalIntegritySummary | 'error';
  }): Promise<void> => {
    fixture.detectChanges();
    TestBed.tick();
    for (const [url, body] of [
      [THEORY_URL, bodies.theory],
      [PRACTICAL_URL, bodies.practical],
    ] as const) {
      if (body === undefined) continue;
      const request = http().expectOne(item => item.url.endsWith(url));
      if (body === 'error') {
        request.flush({}, { status: 503, statusText: 'Unavailable' });
      } else {
        request.flush(body);
      }
    }
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const button = (label: string): HTMLButtonElement | undefined =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(item =>
      item.textContent?.includes(label),
    );

  /** Presses a button that narrows the table: it reads the summaries again, answered here. */
  const press = async (label: string, bodies: Parameters<typeof answer>[0]): Promise<void> => {
    button(label)?.click();
    await answer(bodies);
  };

  it('counts the challenges each filter lists, joining both backends for alerts', async () => {
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory(), practical: practical() });

    const request = http().match(() => true);
    expect(request).toEqual([]);
    expect(text()).toContain('Ver desafíos con apelaciones (1)');
    expect(text()).toContain('Ver desafíos con alertas (2)');
    // The pending count stays the gradebook's, the same source as the pending list.
    expect(text()).toContain('Ver pendientes de corrección (1)');
  });

  it('reads one page of each summary as wide as the backends allow', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    TestBed.tick();

    expect(
      http()
        .expectOne(item => item.url.endsWith(THEORY_URL))
        .request.params.get('size'),
    ).toBe('100');
    expect(
      http()
        .expectOne(item => item.url.endsWith(PRACTICAL_URL))
        .request.params.get('limit'),
    ).toBe('100');
  });

  it('narrows the challenges table to those with appeals, and back, without leaving the page', async () => {
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory(), practical: practical() });

    // Appeals are theoretical only: pressing it reads the theoretical summary again, nothing else.
    await press('Ver desafíos con apelaciones', { theory: theory() });
    expect(http().match(() => true)).toEqual([]);
    expect(fixture.componentInstance.view()).toBe('appeals');
    expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c2']);
    expect(text()).toContain('Theory quiz');
    expect(text()).not.toContain('Loops TP');

    button('Ver todos los desafíos')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.view()).toBe('challenges');
    expect(text()).toContain('Loops TP');
  });

  it('keeps every challenge when an appealed quiz is linked to no challenge', async () => {
    value.set(snapshot());
    status.set('resolved');
    const unlinked = theory({
      challenges: {
        content: [{ challengeId: null, openAppeals: 1, openAlerts: 0 }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      },
    });
    await answer({ theory: unlinked, practical: practical() });

    await press('Ver desafíos con apelaciones', { theory: unlinked });

    expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c2', 'c1']);
  });

  it('narrows the same challenges table to those with alerts in either backend', async () => {
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory(), practical: practical() });

    await press('Ver desafíos con alertas', { theory: theory(), practical: practical() });

    expect(fixture.componentInstance.columns().map(column => column.key)).toEqual([
      'challenge',
      'type',
      'submitted',
      'passed',
    ]);
    expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c2', 'c1']);
  });

  it('counts only the alerts a backend may show: null is not available, never zero', async () => {
    value.set(snapshot());
    status.set('resolved');
    const noIntegrity = theory({
      totals: { openAppeals: 1, openAlerts: null },
      challenges: {
        content: [{ challengeId: 'c2', openAppeals: 1, openAlerts: null }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      },
    });
    await answer({ theory: noIntegrity, practical: practical() });

    expect(text()).toContain('Ver desafíos con alertas (1)');
    await press('Ver desafíos con alertas', { theory: noIntegrity, practical: practical() });
    expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c1']);
  });

  it('offers no alerts button when the account may not see alerts in any backend', async () => {
    // Without the practical evidence capability that summary is never read.
    granted = new Set(['readTheoreticalChallenges']);
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory({ totals: { openAppeals: 1, openAlerts: null } }) });

    expect(text()).toContain('Ver desafíos con apelaciones (1)');
    expect(text()).not.toContain('Ver desafíos con alertas');
    http().verify();
  });

  it('does not let a backend that fails hold the other one', async () => {
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory(), practical: 'error' });

    expect(text()).toContain('Ver desafíos con alertas (1)');
    await press('Ver desafíos con alertas', { theory: theory(), practical: 'error' });
    expect(fixture.componentInstance.narrowWait()).toBeNull();
    expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c2']);
  });

  it('offers a retry in place of the table when every summary it narrows by failed', async () => {
    value.set(snapshot());
    status.set('resolved');
    await answer({ theory: theory(), practical: practical() });

    await press('Ver desafíos con apelaciones', { theory: 'error' });

    expect(fixture.componentInstance.narrowWait()?.failed).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
  });

  it('offers neither list without the capability its screen asks for, and reads neither', () => {
    granted = new Set();
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    TestBed.tick();

    expect(text()).not.toContain('Ver desafíos con apelaciones');
    expect(text()).not.toContain('Ver desafíos con alertas');
    http().verify();
  });

  it('has no back link: it is a course tab of its own', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-back-link')).toBeNull();
  });

  it('renders the table in the page body, not in the header actions slot', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    // app-page projects anything matching [actions] into its header; the table binds [actions].
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-table')).not.toBeNull();
    expect(host.querySelector('header generic-table')).toBeNull();
  });

  it('has one search, the page one: the table does not add its own', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    // The kit table searches by default, and only within the page it shows.
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('generic-search-field').length).toBe(1);
    expect(host.querySelector('generic-table input')).toBeNull();
  });

  it('opens the tracking of a challenge in this course', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.open({ id: 'c1' });

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c1', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
  });

  it('opens the tracking when a row is clicked, and names the button "Ver seguimiento"', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(fixture.componentInstance.actions()[0].label).toBe('Ver seguimiento');
    const firstCell = (fixture.nativeElement as HTMLElement).querySelector('tbody tr td');
    (firstCell as HTMLElement).click();

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c2', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
  });

  it('shows the counts as badges, without a pending column: its button shows them', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    const badges = (row: Element): string[] =>
      Array.from(row.querySelectorAll('generic-badge'), badge => badge.textContent?.trim() ?? '');
    // The cell template receives the whole row: each badge shows its own count, never the row object.
    expect(badges(rows[0])).toEqual(['1', '0']);
    expect(badges(rows[1])).toEqual(['0', '0']);
    expect(text()).not.toContain('Pendientes de corregir');
  });

  it('pages the challenges twenty at a time', () => {
    const base = snapshot();
    const columns = Array.from({ length: 24 }, (_, i) => ({
      ...base.columns[0],
      challengeId: 'c' + i,
      title: 'Challenge ' + i,
    }));
    value.set({ ...base, columns, matrix: null });
    status.set('resolved');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(20);
  });

  it('says so when the course has no challenges', () => {
    value.set({ ...snapshot(), columns: [] });
    status.set('resolved');
    fixture.detectChanges();

    expect(text()).toContain('Este curso todavía no tiene desafíos');
  });

  describe('pending corrections', () => {
    // Without the other lists' capabilities nothing else is read, so `whenStable` waits only for these.
    beforeEach(() => {
      granted = new Set();
    });

    const open = async (): Promise<void> => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();
      fixture.componentInstance.togglePending();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const button = (): HTMLButtonElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.toolbar-row button');

    it('counts in the button the pending corrections of every challenge', () => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();

      expect(fixture.componentInstance.pendingTotal()).toBe(1);
      expect(button()?.textContent).toContain('Ver pendientes de corrección (1)');
    });

    it('disables the button when nothing is waiting for a correction', () => {
      value.set({ ...snapshot(), matrix: null });
      status.set('resolved');
      fixture.detectChanges();

      expect(button()?.disabled).toBe(true);
    });

    it('lists the pending attempts of every student across every challenge of the course', async () => {
      await open();

      const scope = load.mock.calls[0][0] as {
        cohortId: string;
        challenges: { challengeId: string }[];
        students: Map<string, string>;
      };
      expect(scope.cohortId).toBe('cohort-1');
      // Every column, not only the pending ones: a new delivery joins the list on the next read.
      expect(scope.challenges.map(challenge => challenge.challengeId)).toEqual(['c2', 'c1']);
      expect([...scope.students.values()]).toEqual(['Ana', 'Beto']);
      const rows = fixture.componentInstance.pendingRows();
      expect(rows.map(row => [row['id'], row['student'], row['challenge']])).toEqual([
        ['att-1', 'Ana', 'Theory quiz'],
      ]);
      expect(button()?.textContent).toContain('Ver todos los desafíos');
    });

    it('renders the pending attempts in place of the challenges table', async () => {
      await open();

      const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
      expect(rows.length).toBe(1);
      expect(rows[0].textContent).toContain('Ana');
      expect(rows[0].textContent).toContain('Theory quiz');
    });

    it('narrows the pending list by student or by challenge, ignoring accents and case', async () => {
      pendingResult.set({
        items: [
          pendingAttempt(),
          pendingAttempt({
            attemptId: 'att-2',
            studentId: 'b',
            studentName: 'Beto',
            challengeTitle: 'Árboles',
          }),
        ],
      });
      await open();

      fixture.componentInstance.search.set('ANA');
      expect(fixture.componentInstance.pendingRows().map(row => row['id'])).toEqual(['att-1']);
      fixture.componentInstance.search.set('arboles');
      expect(fixture.componentInstance.pendingRows().map(row => row['id'])).toEqual(['att-2']);
    });

    it('narrows the challenges by title and clears the search when the view changes', () => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();

      fixture.componentInstance.search.set('loops');
      expect(fixture.componentInstance.tableRows().map(row => row['id'])).toEqual(['c1']);
      fixture.componentInstance.togglePending();
      expect(fixture.componentInstance.search()).toBe('');
    });

    it('keeps one search in the pending list too', async () => {
      await open();
      fixture.detectChanges();

      expect(fixture.componentInstance.showPending()).toBe(true);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('generic-table input')).toBeNull();
    });

    it('goes back to the challenges table', async () => {
      await open();
      fixture.componentInstance.togglePending();
      fixture.detectChanges();

      expect(fixture.componentInstance.showPending()).toBe(false);
      expect(text()).toContain('Loops TP');
    });

    it('starts the queue with the whole list and opens the review of the chosen attempt', async () => {
      pendingResult.set({
        items: [
          pendingAttempt(),
          pendingAttempt({ attemptId: 'att-2', challengeId: 'c1', contentType: 'PRACTICAL' }),
        ],
      });
      await open();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const queue = TestBed.inject(PendingCorrectionQueue);

      fixture.componentInstance.startQueue({ id: 'att-2' });

      expect(queue.items().map(item => item.attemptId)).toEqual(['att-1', 'att-2']);
      expect(queue.isMember('att-1')).toBe(true);
      expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-2', 'review'], {
        queryParams: { cohortId: 'cohort-1' },
        state: { studentName: 'Ana' },
      });
    });

    it('does nothing when the chosen attempt is not in the list', async () => {
      await open();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      fixture.componentInstance.startQueue({ id: 'unknown' });

      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it('offers a retry when the gradebook cannot be read', () => {
    status.set('error');
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('No se pudieron cargar las entregas');
  });
});
