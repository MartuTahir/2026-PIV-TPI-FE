import { ApplicationRef, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RankingDataPort } from '../../data-access/ranking-data.port';
import type {
  RankingAnonRow,
  RankingRow,
  StaffRankingView,
  StudentRankingView,
} from '../../data-access/ranking.models';
import { PERCENTILE_HELP } from '../../domain/ranking.rules';
import { RankingPageComponent } from './ranking-page.component';

/** The ranking of one course, as `/ranking/:courseId` opens it. */
const IN_COURSE = {
  provide: ActivatedRoute,
  useValue: { paramMap: of(convertToParamMap({ courseId: 'c-1' })) },
};

function row(position: number, over: Partial<RankingRow> = {}): RankingRow {
  return {
    studentId: `s${position}`,
    position,
    name: 'Ana',
    lastName: `N${position}`,
    fileNumber: '1',
    avatar: {} as RankingRow['avatar'],
    xpTotal: 1000 - position,
    nodeLevel: 2,
    percentile: 50,
    zone: 'none',
    badges: 0,
    lives: 3,
    coins: 0,
    lostLives: 0,
    completedExercises: 0,
    mandatoryPassedPct: 100,
    ...over,
  };
}

function create(view: StaffRankingView | null): HTMLElement {
  TestBed.configureTestingModule({
    imports: [RankingPageComponent],
    providers: [
      provideRouter([]),
      provideSpanishI18n(),
      IN_COURSE,
      {
        provide: RankingDataPort,
        useValue: { getRanking: (): Observable<StaffRankingView | null> => of(view) },
      },
    ],
  });
  const fixture = TestBed.createComponent(RankingPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

/** Protected members the specs need to drive. */
function internals(c: RankingPageComponent): {
  page: WritableSignal<number>;
  retry(): void;
  goToMe(): void;
} {
  return c as unknown as ReturnType<typeof internals>;
}

describe('RankingPageComponent', () => {
  it('shows staff names, zone headers and the status of each row', () => {
    const rows = [row(1, { zone: 'p90' }), row(2), row(3, { zone: 'p10', mandatoryPassedPct: 50 })];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 3 });
    const text = el.textContent ?? '';

    expect(text).toContain('Ana N1');
    expect(text).toContain('Candidatos a promoción');
    expect(text).toContain('Zona de riesgo');
    expect(el.querySelectorAll('tbody tr:not(.zone)').length).toBe(3);
  });

  it('explains the percentile with a keyboard-reachable tooltip on its column header', () => {
    const el = create({ role: 'TEACHER', rows: [row(1)], cutoffs: null, totalEnrolled: 1 });
    const tip = el.querySelector('th generic-tooltip');
    const trigger = tip?.querySelector('[tabindex="0"]');

    expect(trigger?.textContent?.trim()).toBe('Percentil');
    trigger?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    TestBed.inject(ApplicationRef).tick();
    expect(el.textContent).toContain(PERCENTILE_HELP);
  });

  it('shows under the name which criterion settled each XP tie (HU-25)', () => {
    const rows = [
      row(1, { xpTotal: 900, tiebreak: 'badges' }),
      row(2, { xpTotal: 900, tiebreak: 'badges' }),
      row(3, { xpTotal: 700, tiebreak: 'lostLives' }),
      row(4, { xpTotal: 700, tiebreak: 'lostLives' }),
      row(5, { xpTotal: 500, tiebreak: 'completedExercises' }),
      row(6, { xpTotal: 500, tiebreak: 'completedExercises' }),
    ];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 6 });
    const notes = [...el.querySelectorAll('tbody .tiebreak')].map(note => note.textContent?.trim());

    expect(notes).toEqual([
      'Desempate por insignias',
      'Desempate por insignias',
      'Desempate por vidas perdidas',
      'Desempate por vidas perdidas',
      'Desempate por ejercicios',
      'Desempate por ejercicios',
    ]);
  });

  it('shows no tiebreak text on rows that are not tied on XP', () => {
    const rows = [row(1, { tiebreak: null }), row(2), row(3, { tiebreak: 'badges' })];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 3 });
    const bodyRows = [...el.querySelectorAll('tbody tr:not(.zone)')];

    expect(bodyRows[0].querySelector('.tiebreak')).toBeNull();
    expect(bodyRows[1].querySelector('.tiebreak')).toBeNull();
    expect(bodyRows[2].querySelector('.tiebreak')?.textContent).toContain(
      'Desempate por insignias',
    );
  });

  it('renders both rows of a shared position, each one saying it is shared', () => {
    const rows = [
      row(1, { studentId: 'a', lastName: 'Uno', xpTotal: 900, tiebreak: 'shared' }),
      row(1, { studentId: 'b', lastName: 'Dos', xpTotal: 900, tiebreak: 'shared' }),
      row(3),
    ];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 3 });
    const bodyRows = [...el.querySelectorAll('tbody tr:not(.zone)')];

    expect(bodyRows).toHaveLength(3);
    expect(bodyRows[0].textContent).toContain('Ana Uno');
    expect(bodyRows[1].textContent).toContain('Ana Dos');
    expect(el.querySelectorAll('tbody .tiebreak')).toHaveLength(2);
    expect(bodyRows[1].querySelector('.tiebreak')?.textContent).toContain('Puesto compartido');
  });

  it('shows the tiebreak text on the anonymous rows and on the own row of the student view', () => {
    const anon = (i: number, over: Partial<RankingRow> = {}): RankingAnonRow => {
      const { studentId, name, lastName, fileNumber, ...rest } = row(i, over);
      void [studentId, name, lastName, fileNumber];
      return { ...rest, pseudonym: `Estudiante #0${i}` };
    };
    const me = row(2, { xpTotal: 900, tiebreak: 'completedExercises' });
    const view: StudentRankingView = {
      role: 'STUDENT',
      me,
      top3: [],
      bottom3: [],
      cutoffs: null,
      list: [anon(1, { xpTotal: 900, tiebreak: 'completedExercises' }), me, anon(3)],
      totalEnrolled: 3,
    };
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        IN_COURSE,
        {
          provide: RankingDataPort,
          useValue: { getRanking: (): Observable<StudentRankingView> => of(view) },
        },
      ],
    });
    const fixture = TestBed.createComponent(RankingPageComponent);
    fixture.detectChanges();
    const bodyRows = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr:not(.zone)'),
    ];

    expect(bodyRows[0].textContent).toContain('Estudiante #01');
    expect(bodyRows[0].querySelector('.tiebreak')?.textContent).toContain(
      'Desempate por ejercicios',
    );
    expect(bodyRows[1].classList.contains('me')).toBe(true);
    expect(bodyRows[1].querySelector('.tiebreak')?.textContent).toContain(
      'Desempate por ejercicios',
    );
    expect(bodyRows[2].querySelector('.tiebreak')).toBeNull();
  });

  it('explains the tiebreak order below the table', () => {
    const el = create({ role: 'TEACHER', rows: [row(1)], cutoffs: null, totalEnrolled: 1 });

    expect(el.textContent).toContain('más insignias, menos vidas perdidas y más ejercicios');
  });

  it('paginates by 10 rows', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 1));
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 12 });

    expect(el.querySelectorAll('tbody tr:not(.zone)').length).toBe(10);
  });

  it('shows a table skeleton, announced once, while the ranking loads', () => {
    const ranking = new Subject<StaffRankingView>();
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        IN_COURSE,
        { provide: RankingDataPort, useValue: { getRanking: () => ranking } },
      ],
    });
    const fixture = TestBed.createComponent(RankingPageComponent);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    expect(el.querySelector('generic-spinner')).toBeNull();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(10);
    expect(el.querySelector('tbody generic-skeleton')).not.toBeNull();
    expect(el.querySelector('[aria-busy="true"] [role="status"]')?.textContent).toContain(
      'Cargando el ranking',
    );
    expect(el.querySelector('table')?.closest('[aria-hidden="true"]')).not.toBeNull();

    ranking.next({
      role: 'TEACHER',
      rows: [row(1), row(2), row(3)],
      cutoffs: null,
      totalEnrolled: 3,
    });
    fixture.detectChanges();

    expect(el.querySelector('generic-skeleton')).toBeNull();
    expect(el.querySelector('[aria-busy="true"]')).toBeNull();
    expect(el.querySelectorAll('tbody tr:not(.zone)')).toHaveLength(3);
  });

  it('shows the error state when the fetch fails', () => {
    const el = create(null);

    expect(el.textContent).toContain('No pudimos traer el ranking');
  });

  it('groups rows by zone so each header shows once', () => {
    const rows = [row(1, { zone: 'p90' }), row(2, { lostLives: 1, zone: 'p90' }), row(3)];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 3 });

    expect(el.querySelectorAll('tr.zone').length).toBe(2);
  });

  it('refetches from the first page when :courseId changes', () => {
    const params = new BehaviorSubject(convertToParamMap({ courseId: 'a' }));
    const staff = (n: number): StaffRankingView => ({
      role: 'TEACHER',
      rows: Array.from({ length: n }, (_, i) => row(i + 1)),
      cutoffs: null,
      totalEnrolled: n,
    });
    const getRanking = vi.fn((id: string) => of(id === 'a' ? staff(25) : staff(3)));
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: RankingDataPort, useValue: { getRanking } },
      ],
    });
    const fixture = TestBed.createComponent(RankingPageComponent);
    const page = internals(fixture.componentInstance);
    fixture.detectChanges();
    page.page.set(2);

    params.next(convertToParamMap({ courseId: 'b' }));
    fixture.detectChanges();

    expect(getRanking).toHaveBeenCalledWith('b');
    expect(page.page()).toBe(0);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('tbody tr:not(.zone)').length).toBe(3);
  });

  it('retries the fetch from the error state', () => {
    const ok: StaffRankingView = {
      role: 'TEACHER',
      rows: [row(1)],
      cutoffs: null,
      totalEnrolled: 1,
    };
    const getRanking = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('boom')))
      .mockReturnValue(of(ok));
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        IN_COURSE,
        { provide: RankingDataPort, useValue: { getRanking } },
      ],
    });
    const fixture = TestBed.createComponent(RankingPageComponent);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(el.textContent).toContain('No pudimos traer el ranking');

    internals(fixture.componentInstance).retry();
    fixture.detectChanges();

    expect(getRanking).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain('Ana N1');
  });

  it('goToMe jumps to the page holding the student and scrolls to their row', async () => {
    const anon = (i: number): RankingAnonRow => {
      const { studentId, name, lastName, fileNumber, ...rest } = row(i);
      void [studentId, name, lastName, fileNumber];
      return { ...rest, pseudonym: `P${i}` };
    };
    const list = Array.from({ length: 15 }, (_, i) => (i === 12 ? row(i + 1) : anon(i + 1)));
    const view: StudentRankingView = {
      role: 'STUDENT',
      me: row(13),
      top3: [],
      bottom3: [],
      cutoffs: null,
      list,
      totalEnrolled: 15,
    };
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        IN_COURSE,
        {
          provide: RankingDataPort,
          useValue: { getRanking: (): Observable<StudentRankingView> => of(view) },
        },
      ],
    });
    const fixture = TestBed.createComponent(RankingPageComponent);
    const page = internals(fixture.componentInstance);
    fixture.detectChanges();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;

    page.goToMe();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(page.page()).toBe(1);
    expect(scroll).toHaveBeenCalled();
  });
});

describe('RankingPageComponent without a course (sidebar entry)', () => {
  const getRanking = vi.fn();
  const course = (id: string, courseBaseName: string): object => ({ id, courseBaseName });

  async function open(courses: object[]): Promise<{ el: HTMLElement; navigate: unknown }> {
    getRanking.mockReset();
    TestBed.configureTestingModule({
      imports: [RankingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
        { provide: RankingDataPort, useValue: { getRanking } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(RankingPageComponent);
    fixture.detectChanges();
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(req => req.url.endsWith('/course/course-cohorts/me?page=0&size=100'))
      .flush({ content: courses });
    await fixture.whenStable();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, navigate };
  }

  it('lists the courses of the user to pick one, without reading any ranking', async () => {
    const { el } = await open([
      course('c-1', 'Programación IV'),
      course('c-2', 'Programación III'),
    ]);

    const links = [...el.querySelectorAll<HTMLAnchorElement>('.course-pick a')];
    expect(links.map(a => a.textContent?.trim())).toEqual(['Programación IV', 'Programación III']);
    expect(links[0].getAttribute('href')).toBe('/ranking/c-1');
    expect(getRanking).not.toHaveBeenCalled();
  });

  it('opens the ranking of the only course straight away', async () => {
    const { navigate } = await open([course('c-9', 'Programación IV')]);

    expect(navigate).toHaveBeenCalledWith(['/ranking', 'c-9'], { replaceUrl: true });
  });

  it('explains that the ranking needs a course when the user has none', async () => {
    const { el, navigate } = await open([]);

    expect(el.textContent).toContain('Todavía no estás en ningún curso');
    expect(navigate).not.toHaveBeenCalled();
  });
});
