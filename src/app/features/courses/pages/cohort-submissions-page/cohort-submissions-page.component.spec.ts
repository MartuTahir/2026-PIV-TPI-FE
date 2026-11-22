import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  CohortRetestEntry,
  CohortRetestOverview,
} from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { GradebookSnapshot } from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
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

const retestEntry = (over: Partial<CohortRetestEntry> = {}): CohortRetestEntry => ({
  challengeId: 'c1',
  publishedRevision: 2,
  outdated: 0,
  openBatchId: null,
  openBatchPhase: null,
  done: 0,
  total: 0,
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

/** What the retest column holds when the challenge has nothing to say. */
const noRetest = { retest: '', retestKind: null, retestBatch: null };

describe('CohortSubmissionsPageComponent', () => {
  let fixture: ComponentFixture<CohortSubmissionsPageComponent>;
  const value = signal<GradebookSnapshot | undefined>(undefined);
  const status = signal<'loading' | 'resolved' | 'error'>('loading');
  const reload = vi.fn();
  const pendingResult = signal<PendingCorrectionsResult>({ items: [] });
  const load = vi.fn((_scope: unknown) => of(pendingResult()));
  const overview = signal<CohortRetestOverview>({ challenges: [] });
  const cohortOverview = vi.fn((_cohortId: string) => of(overview()));

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    value.set(undefined);
    status.set('loading');
    reload.mockReset();
    load.mockClear();
    pendingResult.set({ items: [pendingAttempt()] });
    overview.set({ challenges: [] });
    cohortOverview.mockClear();
    await TestBed.configureTestingModule({
      imports: [CohortSubmissionsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
        { provide: PendingCorrectionsService, useValue: { load } },
        { provide: ChallengeRetestService, useValue: { cohortOverview } },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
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
      {
        id: 'c2',
        challenge: 'Theory quiz',
        type: 'Teórico',
        submitted: 1,
        passed: 0,
        pending: 1,
        ...noRetest,
      },
      {
        id: 'c1',
        challenge: 'Loops TP',
        type: 'Práctico',
        submitted: 0,
        passed: 0,
        pending: 0,
        ...noRetest,
      },
    ]);
    expect(text()).toContain('Entregas');
    expect(text()).toContain('Loops TP');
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

    it('counts in the button the same pending corrections the table shows', () => {
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();

      const inTable = fixture.componentInstance
        .tableRows()
        .reduce((sum, row) => sum + Number(row['pending']), 0);
      expect(fixture.componentInstance.pendingTotal()).toBe(inTable);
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

  describe('the retest of each challenge', () => {
    const retestOf = (id: string): Record<string, unknown> | undefined =>
      fixture.componentInstance.tableRows().find(row => row['id'] === id);

    function show(...entries: CohortRetestEntry[]): void {
      overview.set({ challenges: entries });
      value.set(snapshot());
      status.set('resolved');
      fixture.detectChanges();
    }

    it('reads the overview of the course once, with the cohort of the page', () => {
      show(retestEntry());

      expect(cohortOverview).toHaveBeenCalledTimes(1);
      expect(cohortOverview).toHaveBeenCalledWith('cohort-1');
    });

    it('says how many attempts have a version before and leads to the retest', () => {
      show(retestEntry({ outdated: 4 }));

      expect(retestOf('c1')).toMatchObject({
        retest: '4 con versión anterior · Recorregir',
        retestKind: 'outdated',
      });
      const link = (fixture.nativeElement as HTMLElement).querySelector(
        'a[href="/challenges/practical/retest/c1"]',
      );
      expect(link?.textContent).toContain('Recorregir');
    });

    it('says how far a running batch is', () => {
      show(retestEntry({ openBatchId: 'b1', openBatchPhase: 'RUNNING', done: 3, total: 10 }));

      expect(retestOf('c1')).toMatchObject({
        retest: 'Recorrigiendo 3/10',
        retestKind: 'running',
        retestBatch: 'b1',
      });
    });

    it('says the AI is scoring, with no action to take', () => {
      show(retestEntry({ openBatchId: 'b1', openBatchPhase: 'AWAITING_AI', outdated: 2 }));

      expect(retestOf('c1')).toMatchObject({
        retest: 'La IA está puntuando',
        retestKind: 'awaitingAi',
      });
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'a[href^="/challenges/practical/retest/c1"]',
        ),
      ).toBeNull();
    });

    it('says a batch is ready to confirm and opens it', () => {
      show(retestEntry({ openBatchId: 'b1', openBatchPhase: 'READY', outdated: 2 }));

      expect(retestOf('c1')).toMatchObject({
        retest: 'Listo para confirmar',
        retestKind: 'ready',
        retestBatch: 'b1',
      });
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'a[href="/challenges/practical/retest/c1?batch=b1"]',
        ),
      ).not.toBeNull();
    });

    it('shows no label when there is nothing to say or the overview cannot be read', () => {
      cohortOverview.mockReturnValueOnce(throwError(() => new Error('404')));
      show(retestEntry({ outdated: 4 }));

      expect(retestOf('c1')).toMatchObject(noRetest);
      expect(retestOf('c2')).toMatchObject(noRetest);
    });

    describe('while a batch runs', () => {
      afterEach(() => vi.useRealTimers());

      async function refreshAfter5Seconds(entry: CohortRetestEntry): Promise<void> {
        vi.useFakeTimers();
        fixture = TestBed.createComponent(CohortSubmissionsPageComponent);
        show(entry);
        await vi.advanceTimersByTimeAsync(5_000);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(0);
      }

      it('reads the overview again every five seconds', async () => {
        await refreshAfter5Seconds(
          retestEntry({ openBatchId: 'b1', openBatchPhase: 'RUNNING', done: 1, total: 4 }),
        );

        expect(cohortOverview).toHaveBeenCalledTimes(2);
      });

      it('does not read it again when no batch is running', async () => {
        await refreshAfter5Seconds(retestEntry({ outdated: 3 }));

        expect(cohortOverview).toHaveBeenCalledTimes(1);
      });

      it('stops reading it when the page is destroyed', async () => {
        await refreshAfter5Seconds(retestEntry({ openBatchId: 'b1', openBatchPhase: 'RUNNING' }));
        fixture.destroy();
        cohortOverview.mockClear();

        await vi.advanceTimersByTimeAsync(20_000);

        expect(cohortOverview).not.toHaveBeenCalled();
      });
    });
  });

  it('offers a retry when the gradebook cannot be read', () => {
    status.set('error');
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('No se pudieron cargar las entregas');
  });
});
