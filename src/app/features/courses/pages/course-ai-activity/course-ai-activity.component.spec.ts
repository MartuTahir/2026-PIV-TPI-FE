import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import summary from '../../testing/credits/professor-summary.json';
import students from '../../testing/credits/professor-students.json';
import { CourseAiActivityComponent } from './course-ai-activity.component';

const BASE = '/api/llm/courses/' + summary.course_cohort_id + '/ai-consumption/credits';
const ANA = students.items[0].student_id;
const NO_NAME = students.items[1].student_id;

describe('CourseAiActivityComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CourseAiActivityComponent>>;
  let http: HttpTestingController;
  const cohort = signal({ id: summary.course_cohort_id, aiEnabled: true });
  beforeEach(async () => {
    cohort.set({ id: summary.course_cohort_id, aiEnabled: true });
    await TestBed.configureTestingModule({
      imports: [CourseAiActivityComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: TokenStoreService, useValue: { userId: signal('teacher') } },
        { provide: CohortContextFacade, useValue: { cohort, isStudent: signal(false) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CourseAiActivityComponent);
    fixture.componentRef.setInput('range', { from: '2026-10-01', to: '2026-10-23' });
    fixture.componentRef.setInput('names', { [ANA]: 'Ana Pérez' });
    fixture.componentRef.setInput('rosterStudents', [
      { id: ANA, name: 'Ana Pérez' },
      { id: 'student-without-records', name: 'Bruno Díaz' },
    ]);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));
  function tick(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    tick();
  }
  /** Lets responses and effects run while a request is still open (whenStable would wait). */
  async function pending(): Promise<void> {
    tick();
    await Promise.resolve();
    tick();
  }
  function request(url: string): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne(req => req.url === url);
  }
  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
  async function load(page: unknown = students): Promise<void> {
    tick();
    const report = request(BASE);
    const list = request(BASE + '/students');
    expect(report.request.params.get('from')).toBe('2026-10-01');
    expect(list.request.params.get('to')).toBe('2026-10-23');
    expect(list.request.params.get('limit')).toBe('100');
    report.flush(summary);
    list.flush(page as object);
    await settle();
  }

  it('lists every course student by spend in USD, students without records last, no credits', async () => {
    await load();
    const page = fixture.componentInstance;
    expect(page.filtered().map(row => row.id)).toEqual([ANA, NO_NAME, 'student-without-records']);
    expect(page.filtered()[0]).toMatchObject({
      name: 'Ana Pérez',
      domains: 'Tutor · Clasificador del tutor',
    });
    expect(page.filtered()[2]).toMatchObject({
      name: 'Bruno Díaz',
      amount: null,
      cost: 'Sin uso de IA en el período',
    });
    expect(text()).toContain('Evolución');
    expect(text()).toContain('En qué');
    // Spending is physical cost in USD: no credit balance columns in this section.
    expect(page.columns().map(column => column.key)).toEqual(['name', 'costRank', 'domains']);
    expect(page.studentLink(ANA)).toEqual([
      '/courses',
      summary.course_cohort_id,
      'ai-consumption',
      'credits',
      'students',
      ANA,
    ]);
    expect(text()).not.toContain('courseAiCredits.');
    expect(text()).not.toContain('Ver más');
  });

  it('reads every credit page on its own before showing the table', async () => {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/students').flush({ ...students, items: [], next_cursor: 'opaque' });
    await pending();
    expect(fixture.componentInstance.allLoaded()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('a.student-link')).toBeNull();
    const next = request(BASE + '/students');
    expect(next.request.params.get('cursor')).toBe('opaque');
    next.flush(students);
    await settle();
    expect(fixture.componentInstance.allLoaded()).toBe(true);
    expect(fixture.componentInstance.filtered()).toHaveLength(3);
  });

  it('sorts by spend or name and pages ten students at a time', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...students.items[0],
      student_id: `student-${String(index).padStart(2, '0')}`,
      physical: {
        ...students.items[0].physical,
        totals: {
          ...students.items[0].physical.totals,
          costs: {
            ...students.items[0].physical.totals.costs,
            cost_usd: `0.${String(index + 10)}`,
            known_cost_usd: `0.${String(index + 10)}`,
          },
        },
      },
    }));
    await load({ ...students, items: many });
    const page = fixture.componentInstance;
    expect(page.filtered()[0].id).toBe('student-11');
    expect(page.rows()).toHaveLength(10);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-pagination'),
    ).not.toBeNull();
    page.onSort({ key: 'costRank', direction: 'asc' });
    expect(page.filtered()[0].id).toBe('student-00');
    page.onSort({ key: 'name', direction: 'asc' });
    expect(page.sort()).toEqual({ key: 'name', direction: 'asc' });
    page.page.set(1);
    page.search.set('bruno');
    tick();
    expect(page.page()).toBe(0);
    expect(page.filtered().map(row => row.name)).toEqual(['Bruno Díaz']);

    page.page.set(1);
    page.onPageSizeChange(20);
    tick();
    expect(page.pageSize()).toBe(20);
    expect(page.page()).toBe(0);
    expect(page.rows()).toHaveLength(14);
  });

  it('clamps the page when the available roster shrinks after a refresh', async () => {
    await load();
    fixture.componentRef.setInput(
      'rosterStudents',
      Array.from({ length: 25 }, (_, i) => ({ id: 'new-' + i, name: 'Student ' + i })),
    );
    tick();
    fixture.componentInstance.page.set(2);
    tick();
    expect(fixture.componentInstance.page()).toBe(2);
    fixture.componentRef.setInput('rosterStudents', []);
    tick();
    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.rows().length).toBeGreaterThan(0);
  });
  it('changes the chart granularity without reloading the student list', async () => {
    await load();
    fixture.componentInstance.setGranularity('week');
    tick();
    const report = request(BASE);
    expect(report.request.params.get('granularity')).toBe('week');
    http.expectNone(req => req.url === BASE + '/students');
    report.flush(summary);
    await settle();
    expect(fixture.componentInstance.filtered()).toHaveLength(3);
  });

  it('searches ignoring accents and says when nobody matches', async () => {
    await load();
    const page = fixture.componentInstance;
    page.search.set('ana perez');
    tick();
    expect(page.filtered().map(row => row.name)).toEqual(['Ana Pérez']);
    page.search.set('zzz');
    tick();
    expect(page.filtered()).toEqual([]);
    expect(text()).toContain('Ningún alumno de la lista coincide');
    http.expectNone(() => true);
  });

  it('does not query while the course has AI disabled', () => {
    cohort.set({ id: summary.course_cohort_id, aiEnabled: false });
    tick();
    http.expectNone(() => true);
  });
});
