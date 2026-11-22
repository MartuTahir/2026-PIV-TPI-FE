import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ResourceInvalidationService } from '../../../../core/realtime/resource-invalidation.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { GradebookColumn } from '../../data-access/cohort-grades.models';
import {
  CourseGradesSummaryView,
  GradesSummaryChallenge,
} from '../../data-access/cohort-grades-summary.models';
import {
  CohortGradesSummaryService,
  CohortSubmissionsData,
} from '../../data-access/cohort-grades-summary.service';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsService,
  PendingQueuePage,
  PendingQueueQuery,
  StudentSearchResult,
} from '../../data-access/pending-corrections.service';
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

const challengeFigures = (
  challengeId: string,
  title: string,
  over: Partial<GradesSummaryChallenge> = {},
): GradesSummaryChallenge => ({
  challengeId,
  title,
  mandatory: true,
  approvalRatePct: null,
  averageAttempts: null,
  avgResolutionSeconds: null,
  lateSubmissions: null,
  pendingCorrection: 0,
  submitted: 0,
  passed: 0,
  failed: 0,
  annulledAttempts: null,
  ...over,
});

const column = (
  challengeId: string,
  title: string,
  contentType: 'PRACTICAL' | 'THEORETICAL',
): GradebookColumn => ({
  challengeId,
  title,
  sectionId: 's1',
  sectionName: 'Unit 1',
  mandatory: true,
  approvalThreshold: null,
  contentType,
});

const summaryOf = (challenges: GradesSummaryChallenge[]): CourseGradesSummaryView => ({
  courseId: 'cohort-1',
  generatedAt: null,
  status: 'AVAILABLE',
  source: 'engine',
  rule: 'AVERAGE_MANDATORY',
  approvalThreshold: 60,
  students: {
    total: 2,
    approved: 0,
    failed: 0,
    inProgress: 1,
    notStarted: 1,
    pendingCorrectionAttempts: 1,
  },
  finalScore: {
    average: null,
    median: null,
    distribution: { '0-19': 0, '20-39': 0, '40-59': 0, '60-79': 0, '80-100': 0 },
  },
  challenges,
});

/** The summary of the course as the page reads it: the theory quiz has one attempt to correct. */
const snapshot = (): CohortSubmissionsData => ({
  columns: [column('c1', 'Loops TP', 'PRACTICAL'), column('c2', 'Theory quiz', 'THEORETICAL')],
  summary: summaryOf([
    challengeFigures('c1', 'Loops TP'),
    challengeFigures('c2', 'Theory quiz', { submitted: 1, pendingCorrection: 1 }),
  ]),
});

describe('CohortSubmissionsPageComponent', () => {
  let fixture: ComponentFixture<CohortSubmissionsPageComponent>;
  const value = signal<CohortSubmissionsData | undefined>(undefined);
  const status = signal<'loading' | 'resolved' | 'error'>('loading');
  const reload = vi.fn();
  const pendingResult = signal<PendingQueuePage>({ items: [], total: 0 });
  const page = vi.fn((_query: PendingQueueQuery, _scope: unknown) => of(pendingResult()));
  const count = vi.fn((_cohortId: string) => of(1));
  const students = signal<StudentSearchResult>({ students: new Map(), tooBroad: false });
  const searchStudents = vi.fn((_cohortId: string, _term: string) => of(students()));
  let watched: { scope: () => unknown; onChange: () => void } | undefined;
  const watch = vi.fn(
    (_resource: string, scope: () => unknown, onChange: () => void): (() => void) => {
      watched = { scope, onChange };
      return () => undefined;
    },
  );

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    value.set(undefined);
    status.set('loading');
    reload.mockReset();
    page.mockClear();
    count.mockClear();
    searchStudents.mockClear();
    watch.mockClear();
    watched = undefined;
    students.set({ students: new Map(), tooBroad: false });
    pendingResult.set({ items: [pendingAttempt()], total: 1 });
    await TestBed.configureTestingModule({
      imports: [CohortSubmissionsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
        { provide: PendingCorrectionsService, useValue: { page, count, searchStudents } },
        { provide: ResourceInvalidationService, useValue: { watch } },
        {
          provide: CohortGradesSummaryService,
          useValue: {
            submissionsResource: (): object => ({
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
      { id: 'c2', challenge: 'Theory quiz', type: 'Teórico', submitted: 1, passed: 0, pending: 1 },
      { id: 'c1', challenge: 'Loops TP', type: 'Práctico', submitted: 0, passed: 0, pending: 0 },
    ]);
    expect(text()).toContain('Entregas');
    expect(text()).toContain('Loops TP');
  });

  it('challengesViewComesFromTheSummary', () => {
    const data = snapshot();
    data.summary.challenges[0] = challengeFigures('c1', 'Loops TP', { submitted: 9, passed: 5 });
    value.set(data);
    status.set('resolved');
    fixture.detectChanges();

    // Counts and the type come from the engine summary and the roadmap columns, no gradebook.
    expect(fixture.componentInstance.tableRows()).toEqual([
      { id: 'c2', challenge: 'Theory quiz', type: 'Teórico', submitted: 1, passed: 0, pending: 1 },
      { id: 'c1', challenge: 'Loops TP', type: 'Práctico', submitted: 9, passed: 5, pending: 0 },
    ]);
  });

  it('goes back to the grades of the course', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const back = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="/courses/cohort-1/grades"]',
    );
    expect(back?.textContent).toContain('Calificaciones');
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

  it('shows the counts as badges, the pending ones highlighted only when there are any', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    const badges = (row: Element): string[] =>
      Array.from(row.querySelectorAll('generic-badge'), badge => badge.textContent?.trim() ?? '');
    // The cell template receives the whole row: each badge shows its own count, never the row object.
    expect(badges(rows[0])).toEqual(['1', '0', '1']);
    expect(badges(rows[1])).toEqual(['0', '0', '0']);
    expect(fixture.componentInstance.pendingTone({ pending: 1 })).toBe('gold');
    expect(fixture.componentInstance.pendingTone({ pending: 0 })).toBe('neutral');
  });

  it('pages the challenges twenty at a time', () => {
    const base = snapshot();
    const columns = Array.from({ length: 24 }, (_, i) => ({
      ...base.columns[0],
      challengeId: 'c' + i,
      title: 'Challenge ' + i,
    }));
    value.set({
      columns,
      summary: summaryOf(columns.map(item => challengeFigures(item.challengeId, item.title))),
    });
    status.set('resolved');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(20);
  });

  it('says so when the course has no challenges', () => {
    value.set({ columns: [], summary: summaryOf([]) });
    status.set('resolved');
    fixture.detectChanges();

    expect(text()).toContain('Este curso todavía no tiene desafíos');
  });

  describe('pending corrections', () => {
    const settle = async (): Promise<void> => {
      for (let round = 0; round < 3; round++) {
        fixture.detectChanges();
        await fixture.whenStable();
      }
    };
    const open = async (): Promise<void> => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();
      fixture.componentInstance.togglePending();
      await settle();
    };
    const search = async (term: string): Promise<void> => {
      fixture.componentInstance.search.set(term);
      fixture.detectChanges();
      fixture.componentInstance.applySearchNow();
      await settle();
    };
    const lastQuery = (): PendingQueueQuery => page.mock.lastCall![0];
    const button = (): HTMLButtonElement | undefined =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
        candidate =>
          /pendientes de corrección|todos los desafíos/.test(candidate.textContent ?? ''),
      );

    it('pendingButtonCountComesFromTheServerTotal', async () => {
      count.mockReturnValue(of(7));
      value.set(snapshot());
      status.set('resolved');
      await settle();

      expect(count).toHaveBeenCalledWith('cohort-1');
      expect(fixture.componentInstance.pendingTotal()).toBe(7);
      expect(button()?.textContent).toContain('Ver pendientes de corrección (7)');
    });

    it('disables the button when nothing is waiting for a correction', async () => {
      count.mockReturnValue(of(0));
      value.set(snapshot());
      status.set('resolved');
      await settle();

      expect(button()?.disabled).toBe(true);
    });

    it('pendingListShowsOnePageWithServerTotal', async () => {
      pendingResult.set({ items: [pendingAttempt()], total: 45 });
      await open();

      expect(page).toHaveBeenCalledTimes(1);
      expect(lastQuery()).toEqual({
        cohortId: 'cohort-1',
        page: 0,
        size: 20,
        sort: 'submitted_at_asc',
        challengeIds: [],
        studentIds: [],
        matchAny: false,
      });
      const rows = fixture.componentInstance.pendingRows();
      expect(rows.map(row => [row['id'], row['student'], row['challenge']])).toEqual([
        ['att-1', 'Ana', 'Theory quiz'],
      ]);
      expect(fixture.componentInstance.pendingShownTotal()).toBe(45);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('generic-pagination')).not.toBeNull();
      expect(host.querySelector('[role="status"]')?.textContent).toContain('45');
      expect(button()?.textContent).toContain('Ver todos los desafíos');
    });

    it('passes the course challenges and no roster names', async () => {
      await open();

      const scope = page.mock.lastCall![1] as {
        cohortId: string;
        challenges: { challengeId: string }[];
        students: Map<string, string>;
      };
      expect(scope.cohortId).toBe('cohort-1');
      // Every column, not only the pending ones: a new delivery joins the list on the next read.
      expect(scope.challenges.map(challenge => challenge.challengeId)).toEqual(['c2', 'c1']);
      // The page no longer reads the roster: the students are named when the page is read.
      expect([...scope.students.values()]).toEqual([]);
    });

    it('searchByChallengeTitleSendsChallengeIds', async () => {
      await open();

      await search('LOOPS');

      expect(lastQuery()).toMatchObject({ challengeIds: ['c1'], studentIds: [], matchAny: false });
    });

    it('searchByStudentSendsStudentIds', async () => {
      students.set({ students: new Map([['b', 'Beto']]), tooBroad: false });
      await open();

      await search('bet');

      expect(searchStudents).toHaveBeenCalledWith('cohort-1', 'bet');
      expect(lastQuery()).toMatchObject({ challengeIds: [], studentIds: ['b'], matchAny: false });
    });

    it('does not look for students with fewer than three characters', async () => {
      await open();

      await search('lo');

      expect(searchStudents).not.toHaveBeenCalled();
      expect(lastQuery()).toMatchObject({ challengeIds: ['c1'], studentIds: [] });
    });

    it('searchMatchingBothUsesMatchAny', async () => {
      students.set({ students: new Map([['b', 'Beto Theory']]), tooBroad: false });
      await open();

      await search('theory');

      expect(lastQuery()).toMatchObject({
        challengeIds: ['c2'],
        studentIds: ['b'],
        matchAny: true,
      });
    });

    it('tooBroadStudentSearchAsksToRefine', async () => {
      students.set({ students: new Map(), tooBroad: true });
      await open();
      page.mockClear();

      await search('mar');

      expect(page).not.toHaveBeenCalled();
      expect(fixture.componentInstance.pendingState()).toBe('refine');
      expect(text()).toContain('coincide con demasiados alumnos');
    });

    it('says nothing matches when the text is neither a challenge nor a student', async () => {
      await open();
      page.mockClear();

      await search('zzzz');

      expect(page).not.toHaveBeenCalled();
      expect(fixture.componentInstance.pendingRows()).toEqual([]);
      expect(text()).toContain('Ningún intento pendiente coincide con la búsqueda');
    });

    it('sortSelectSendsSubmittedAtDesc', async () => {
      await open();

      fixture.componentInstance.setPendingSort('submitted_at_desc');
      await settle();

      expect(lastQuery()).toMatchObject({ sort: 'submitted_at_desc', page: 0 });
    });

    it('goes back to the first page when the search, the sort or the size changes', async () => {
      pendingResult.set({ items: [pendingAttempt()], total: 200 });
      await open();
      fixture.componentInstance.onPendingPageChange(3);
      await settle();
      expect(lastQuery().page).toBe(3);

      fixture.componentInstance.setPendingSort('submitted_at_desc');
      await settle();
      expect(lastQuery().page).toBe(0);

      fixture.componentInstance.onPendingPageChange(2);
      await settle();
      fixture.componentInstance.onPendingPageSizeChange(50);
      await settle();
      expect(lastQuery()).toMatchObject({ page: 0, size: 50 });
    });

    it('moves to the last page when the page asked for is empty and the queue is not', async () => {
      pendingResult.set({ items: [pendingAttempt()], total: 45 });
      await open();
      fixture.componentInstance.onPendingPageChange(4);
      pendingResult.set({ items: [], total: 45 });
      await settle();

      expect(lastQuery().page).toBe(2);
    });

    it('reloadsTheSamePageOnInvalidation', async () => {
      pendingResult.set({ items: [pendingAttempt()], total: 200 });
      await open();
      await search('loops');
      fixture.componentInstance.onPendingPageChange(2);
      await settle();
      page.mockClear();
      count.mockClear();

      expect(watch).toHaveBeenCalledWith(
        'course-attempts',
        expect.any(Function),
        expect.any(Function),
      );
      expect(watched?.scope()).toEqual({ courseId: 'cohort-1' });
      watched?.onChange();
      await settle();

      expect(page).toHaveBeenCalledTimes(1);
      expect(lastQuery()).toMatchObject({ page: 2, challengeIds: ['c1'] });
      expect(count).toHaveBeenCalledTimes(1);
      // The page on screen stays while it is read again: no skeleton in its place.
      expect(fixture.componentInstance.pendingRows().length).toBe(1);
    });

    it('reloadsTheSummaryOnInvalidation', () => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();

      watched?.onChange();

      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('noPollingTimerIsRegistered', async () => {
      const interval = vi.spyOn(globalThis, 'setInterval');
      await open();
      await search('loops');

      expect(interval).not.toHaveBeenCalled();
      interval.mockRestore();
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

      expect(fixture.componentInstance.showPending()).toBe(true);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelectorAll('generic-search-field').length).toBe(1);
      expect(host.querySelector('generic-table input')).toBeNull();
    });

    it('goes back to the challenges table', async () => {
      await open();
      fixture.componentInstance.togglePending();
      await settle();

      expect(fixture.componentInstance.showPending()).toBe(false);
      expect(text()).toContain('Loops TP');
    });

    it('starts the queue with the page on screen and opens the review of the chosen attempt', async () => {
      pendingResult.set({
        items: [
          pendingAttempt(),
          pendingAttempt({ attemptId: 'att-2', challengeId: 'c1', contentType: 'PRACTICAL' }),
        ],
        total: 30,
      });
      await open();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const queue = TestBed.inject(PendingCorrectionQueue);

      fixture.componentInstance.startQueue({ id: 'att-2' });

      expect(queue.items().map(item => item.attemptId)).toEqual(['att-1', 'att-2']);
      expect(queue.total()).toBe(30);
      expect(queue.hasNextPage()).toBe(true);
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
