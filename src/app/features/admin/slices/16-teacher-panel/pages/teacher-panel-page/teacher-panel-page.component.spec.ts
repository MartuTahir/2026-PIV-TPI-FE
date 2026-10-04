import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { GenericTable } from '@2026-p4-fe/ui';
import { vi } from 'vitest';

import { StudentActivitySummary } from '../../../../data-access/reports.models';
import { TeacherPanel } from '../../data-access/teacher-panel.models';
import { TeacherPanelPageComponent } from './teacher-panel-page.component';

const PANEL_URL = '/api/backoffice/reports/courses/CURS-1/teacher';

const student = (overrides: Partial<StudentActivitySummary>): StudentActivitySummary => ({
  courseId: 'CURS-1',
  studentId: 'student-0',
  lastActivityAt: '2026-10-01T10:00:00-03:00',
  attempts: 10,
  passed: 5,
  failed: 5,
  livesExhausted: 0,
  riskLevel: 'GREEN',
  riskFactors: null,
  riskComputedAt: '2026-10-02T10:00:00-03:00',
  previousRiskLevel: null,
  ...overrides,
});

const panel = (overrides: Partial<TeacherPanel> = {}): TeacherPanel => ({
  courseId: 'CURS-1',
  students: [
    student({ studentId: 'green-01', riskLevel: 'GREEN' }),
    student({
      studentId: 'red-0001',
      riskLevel: 'RED',
      previousRiskLevel: 'YELLOW',
      riskFactors: 'INACTIVITY_GT_10_DAYS',
    }),
    student({ studentId: 'yellow01', riskLevel: 'YELLOW' }),
  ],
  riskDistribution: { RED: 1, YELLOW: 1, GREEN: 1 },
  courseApprovalRate: 50,
  freshness: null,
  ...overrides,
});

describe('TeacherPanelPageComponent', () => {
  let fixture: ComponentFixture<TeacherPanelPageComponent>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    navigate = vi.fn();
    await TestBed.configureTestingModule({
      imports: [TeacherPanelPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeacherPanelPageComponent);
  });

  afterEach(() => {
    http.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Only renders: with a request pending, whenStable() would wait for an answer that never comes. */
  function openCourse(courseId = 'CURS-1'): void {
    fixture.componentRef.setInput('courseId', courseId);
    fixture.detectChanges();
  }

  async function answer(body: TeacherPanel): Promise<void> {
    http.expectOne(PANEL_URL).flush(body);
    await settle();
  }

  async function fail(status: number): Promise<void> {
    http.expectOne(PANEL_URL).flush({ message: 'denied by rule X' }, { status, statusText: 'x' });
    await settle();
  }

  /** Student ids shown in the table, in order. */
  function listedStudents(): string[] {
    return Array.from(element().querySelectorAll('generic-table tbody tr')).map(
      row => row.querySelector('td')?.textContent?.trim() ?? '',
    );
  }

  it('should ask for a course and request nothing when the route has none', async () => {
    await settle();

    expect(element().textContent).toContain('Elegí un curso');
    http.expectNone(() => true);
  });

  it('should request the panel of the course in the route', async () => {
    openCourse();

    await answer(panel());

    expect(element().textContent).toContain('Panel cargado. Mostrando 3 de 3 alumnos.');
  });

  it('should list the students most urgent first with the risk in words', async () => {
    openCourse();

    await answer(panel());

    expect(listedStudents()).toEqual(['red-0001', 'yellow01', 'green-01']);
    expect(element().textContent).toContain('🔴 Riesgo alto');
    expect(element().textContent).toContain('Más de 10 días sin actividad');
    expect(element().textContent).toContain('Empeoró');
  });

  it('should show the counts of every level and the approval rate', async () => {
    openCourse();

    await answer(panel({ courseApprovalRate: 46.67 }));

    const summary = element().querySelector('app-teacher-panel-risk-summary')?.textContent ?? '';
    expect(summary).toContain('46,67 %');
    expect(summary).toContain('Riesgo alto');
    expect(summary).toContain('Riesgo medio');
    expect(summary).toContain('Riesgo bajo');
  });

  it('should say there is no approval data when the backend cannot compute it', async () => {
    openCourse();

    await answer(panel({ courseApprovalRate: null }));

    expect(element().querySelector('app-teacher-panel-risk-summary')?.textContent).toContain(
      'Sin datos',
    );
  });

  it('should say the freshness was not reported instead of showing an empty badge', async () => {
    openCourse();

    await answer(panel({ freshness: null }));

    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
    expect(element().querySelector('.header-actions')?.textContent).toContain(
      'Frescura no informada',
    );
  });

  it('should say the freshness was not reported when it has no sources', async () => {
    openCourse();

    await answer(
      panel({ freshness: { asOf: null, stale: true, thresholdMinutes: 15, sources: [] } }),
    );

    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
    expect(element().querySelector('.header-actions')?.textContent).toContain(
      'Frescura no informada',
    );
  });

  it('should reuse the freshness badge with the freshness of the panel', async () => {
    openCourse();

    await answer(
      panel({
        freshness: {
          asOf: '2026-10-04T10:00:00Z',
          stale: false,
          thresholdMinutes: 15,
          sources: [
            {
              sourceTeam: 'T03',
              status: 'FRESH',
              lastEventAt: '2026-10-04T10:00:00Z',
              minutesSinceLastEvent: 2,
            },
          ],
        },
      }),
    );

    expect(element().querySelector('app-freshness-header-badge')?.textContent).toContain(
      'Datos sincronizados',
    );
  });

  it('should keep only the students of the chosen risk level', async () => {
    openCourse();
    await answer(panel());

    fixture.componentInstance.onFilterChange('YELLOW');
    await settle();

    expect(listedStudents()).toEqual(['yellow01']);
  });

  it('should say no student has the level when the filter leaves nobody', async () => {
    openCourse();
    await answer(
      panel({
        students: [student({ studentId: 'green-01', riskLevel: 'GREEN' })],
        riskDistribution: { GREEN: 1 },
      }),
    );

    fixture.componentInstance.onFilterChange('RED');
    await settle();

    expect(element().textContent).toContain('Ningún alumno con ese nivel de riesgo');
    expect(listedStudents()).toEqual([]);
  });

  it('should go back to every student when the filter value is unknown', async () => {
    openCourse();
    await answer(panel());
    fixture.componentInstance.onFilterChange('RED');
    await settle();

    fixture.componentInstance.onFilterChange(undefined);
    await settle();

    expect(listedStudents().length).toBe(3);
  });

  it('should start again from every student when another course is requested', async () => {
    openCourse();
    await answer(panel());
    fixture.componentInstance.onFilterChange('RED');
    await settle();

    fixture.componentRef.setInput('courseId', 'CURS-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.filter()).toBe('ALL');
    http
      .expectOne('/api/backoffice/reports/courses/CURS-2/teacher')
      .flush(panel({ courseId: 'CURS-2' }));
  });

  it('should say the course has no students instead of an empty table', async () => {
    openCourse();

    await answer(panel({ students: [], riskDistribution: {} }));

    expect(element().textContent).toContain('Sin alumnos con datos');
    expect(element().querySelector('generic-table')).toBeNull();
  });

  it('should show a plain message and no data on a 403', async () => {
    openCourse();

    await fail(403);

    const text = element().textContent ?? '';
    expect(text).toContain('Sin acceso a este curso');
    expect(text).not.toContain('denied by rule X');
    expect(element().querySelector('generic-table')).toBeNull();
    expect(element().querySelector('app-teacher-panel-risk-summary')).toBeNull();
    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
    expect(element().querySelector('generic-callout generic-button')).toBeNull();
  });

  it('should say the course was not found on a 404', async () => {
    openCourse();

    await fail(404);

    expect(element().textContent).toContain('Curso no encontrado');
  });

  it('should offer a retry that asks again after a server error', async () => {
    openCourse();
    await fail(500);

    expect(element().textContent).toContain('No se pudo cargar el panel');
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();
    fixture.detectChanges();

    await answer(panel());
    expect(listedStudents().length).toBe(3);
  });

  it('should announce the failure to screen readers', async () => {
    openCourse();

    await fail(403);

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Sin acceso a este curso',
    );
  });

  it('should announce how many students the filter leaves', async () => {
    openCourse();
    await answer(panel());

    fixture.componentInstance.onFilterChange('RED');
    await settle();

    expect(element().querySelector('[aria-live="polite"]')?.textContent).toContain(
      'Mostrando 1 de 3 alumnos.',
    );
  });

  it('should show the whole student id so students with a shared prefix can be told apart', async () => {
    openCourse();

    await answer(
      panel({
        students: [
          student({ studentId: 'student-0000000001', riskLevel: 'RED' }),
          student({ studentId: 'student-0000000002', riskLevel: 'RED' }),
        ],
        riskDistribution: { RED: 2 },
      }),
    );

    expect(listedStudents()).toEqual(['student-0000000001', 'student-0000000002']);
  });

  it('should treat a course made of spaces as no course and request nothing', async () => {
    fixture.componentRef.setInput('courseId', '   ');
    await settle();

    expect(element().textContent).toContain('Elegí un curso');
    http.expectNone(() => true);
  });

  it('should read the panel again when the user asks to refresh', async () => {
    openCourse();
    await answer(panel());

    const refresh = Array.from(
      element().querySelectorAll<HTMLElement>('.header-actions generic-button'),
    )[0];
    refresh.click();
    fixture.detectChanges();

    await answer(panel({ students: [student({ studentId: 'only-one', riskLevel: 'RED' })] }));
    expect(listedStudents()).toEqual(['only-one']);
  });

  it('should go back to the first table page when the filter leaves fewer rows than that page', async () => {
    // GIVEN: 30 students on a table of 25 per page, and the user looking at page 2
    const many = Array.from({ length: 30 }, (_, index) =>
      student({ studentId: `green-${String(index).padStart(2, '0')}`, riskLevel: 'GREEN' }),
    );
    openCourse();
    await answer(
      panel({
        students: [...many, student({ studentId: 'red-0001', riskLevel: 'RED' })],
        riskDistribution: { RED: 1, GREEN: 30 },
      }),
    );
    const table = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    table.go(2);
    await settle();
    expect(table.page()).toBe(2);

    // WHEN: the filter leaves a single row
    fixture.componentInstance.onFilterChange('RED');
    await settle();

    // THEN: without the reset the table would be on a page that no longer exists, and empty
    expect(table.page()).toBe(1);
    expect(listedStudents()).toEqual(['red-0001']);
  });

  it('should navigate to the panel of the course the user asks for', () => {
    // GIVEN / WHEN
    fixture.componentInstance.onCourseSelected('CURS-9');

    // THEN
    expect(navigate).toHaveBeenCalledWith(['/admin/reports/teacher', 'CURS-9']);
  });
});
