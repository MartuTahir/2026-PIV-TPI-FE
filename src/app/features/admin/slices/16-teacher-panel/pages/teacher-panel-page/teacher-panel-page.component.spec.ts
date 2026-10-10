import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { vi } from 'vitest';

import { TokenStoreService } from '../../../../../../core/services/token-store.service';
import { meWithRole } from '../../../../../../testing/me-with-role.testing';

import {
  CourseCohortPageResponse,
  MyCohortSummary,
} from '../../../../../courses/data-access/course-cohort.models';
import { AdminUser } from '../../../../data-access/admin-users.model';
import { StudentActivitySummary } from '../../../../data-access/reports.models';
import { TeacherPanel } from '../../data-access/teacher-panel.models';
import { TeacherPanelPageComponent } from './teacher-panel-page.component';

const PANEL_URL = '/api/backoffice/reports/courses/CURS-1/teacher';
const USERS_URL = '/api/users';
const MY_COURSES_URL = '/api/course/course-cohorts/me';

const cohort = (overrides: Partial<MyCohortSummary> = {}): MyCohortSummary => ({
  id: 'CURS-1',
  courseBaseName: 'Programación IV',
  status: 'ACTIVE',
  startDate: '2026-08-03',
  endDate: '2026-11-27',
  ...overrides,
});

const cohortPage = (cohorts: MyCohortSummary[]): CourseCohortPageResponse => ({
  content: cohorts as CourseCohortPageResponse['content'],
  page: 0,
  size: 100,
  totalElements: cohorts.length,
  totalPages: 1,
});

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

const account = (id: string, firstNames: string, lastNames: string): AdminUser => ({
  id,
  firstNames,
  lastNames,
  email: `${id}@alumnos.frc.utn.edu.ar`,
  role: 'STUDENT',
  accountStatus: 'ACTIVE',
  legajo: `L-${id}`,
});

const USERS: AdminUser[] = [
  account('green-01', 'Gabriela', 'Verde'),
  account('red-0001', 'Rosa', 'Rojo'),
  account('yellow01', 'Yago', 'Amarillo'),
];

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
    // The courses of the picker are not what these tests are about: a test that never settles
    // leaves that request open, and only the panel and directory requests must be accounted for.
    answerMyCourses();
    http.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /**
   * Answers the request of the user's own courses, if it is still open. Every test opens the page,
   * so settle() answers it with no courses unless a test answered it first with some.
   */
  function answerMyCourses(cohorts: MyCohortSummary[] = []): void {
    http
      .match(request => request.url.startsWith(MY_COURSES_URL))
      .forEach(request => request.flush(cohortPage(cohorts)));
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    answerMyCourses();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Only renders: with a request pending, whenStable() would wait for an answer that never comes. */
  function openCourse(courseId = 'CURS-1'): void {
    fixture.componentRef.setInput('courseId', courseId);
    fixture.detectChanges();
  }

  /** Answers the users directory: with the accounts, or with an error status. */
  function answerDirectory(users: AdminUser[] | number = USERS): void {
    const request = http.expectOne(USERS_URL);
    if (typeof users === 'number') {
      request.flush({ message: 'denied' }, { status: users, statusText: 'x' });
    } else {
      request.flush(users);
    }
  }

  async function answer(body: TeacherPanel, users: AdminUser[] | number = USERS): Promise<void> {
    http.expectOne(PANEL_URL).flush(body);
    answerDirectory(users);
    await settle();
  }

  async function fail(status: number): Promise<void> {
    http.expectOne(PANEL_URL).flush({ message: 'denied by rule X' }, { status, statusText: 'x' });
    answerDirectory();
    await settle();
  }

  /** Names shown in the table, in order. */
  function listedNames(): string[] {
    return Array.from(element().querySelectorAll('generic-table tbody tr td:nth-child(2)')).map(
      cell => (cell.textContent ?? '').split(' · ')[0].trim(),
    );
  }

  /** Opens the menu called `menu` ("Riesgo" or "Evolución") and picks the item whose text contains `text`. */
  function pickFilter(text: string, menu = 'Riesgo'): void {
    const trigger = Array.from(
      element().querySelectorAll<HTMLElement>(
        'app-teacher-panel-filter-menu button[aria-haspopup="menu"]',
      ),
    ).find(candidate => candidate.textContent?.trim().startsWith(menu));
    trigger?.click();
    fixture.detectChanges();
    const item = Array.from(element().querySelectorAll<HTMLElement>('[role="menuitem"]')).find(
      candidate => candidate.textContent?.includes(text),
    );
    item?.click();
    fixture.detectChanges();
  }

  const filterMenus = (): string[] =>
    Array.from(
      element().querySelectorAll('app-teacher-panel-filter-menu button[aria-haspopup="menu"]'),
    ).map(button => button.textContent?.trim() ?? '');

  /** Clicks the Detail button of the student listed at `position` (0-based). */
  function openDetailOf(position: number): void {
    const buttons = element().querySelectorAll<HTMLElement>('tbody button.action');
    buttons[position].click();
    fixture.detectChanges();
  }

  const dialog = (): HTMLElement | null => element().querySelector('[role="dialog"]');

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

  it('should list the students most urgent first with their name and email, not their id', async () => {
    openCourse();

    await answer(panel());

    expect(listedNames()).toEqual(['Rosa Rojo', 'Yago Amarillo', 'Gabriela Verde']);
    const text = element().textContent ?? '';
    expect(text).toContain('red-0001@alumnos.frc.utn.edu.ar');
    expect(text).toContain('L-red-0001');
    expect(text).toContain('Riesgo alto');
    expect(text).not.toContain('Más de 10 días sin actividad');
  });

  it('should show the id of a student the directory does not know', async () => {
    openCourse();

    await answer(panel(), [account('green-01', 'Gabriela', 'Verde')]);

    const text = element().textContent ?? '';
    expect(text).toContain('Alumno sin datos de cuenta');
    expect(text).toContain('red-0001');
  });

  it('should keep working with ids and say so when the directory cannot be read', async () => {
    openCourse();

    await answer(panel(), 403);

    expect(element().textContent).toContain('No se pudo leer el directorio de usuarios');
    expect(listedNames()).toEqual([
      'Alumno sin datos de cuenta',
      'Alumno sin datos de cuenta',
      'Alumno sin datos de cuenta',
    ]);
    expect(element().querySelectorAll('generic-table tbody tr').length).toBe(3);
  });

  it('should not warn about the directory when it was read', async () => {
    openCourse();

    await answer(panel());

    expect(element().textContent).not.toContain('No se pudo leer el directorio de usuarios');
  });

  it('should ask for the directory once, not once per student', async () => {
    openCourse();

    await answer(panel());

    // answerDirectory used expectOne: a second request would have made verify() fail
    expect(listedNames().length).toBe(3);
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

  it('should keep only the students of the level picked in the filter menu', async () => {
    openCourse();
    await answer(panel());

    pickFilter('Riesgo medio');

    expect(listedNames()).toEqual(['Yago Amarillo']);
    expect(filterMenus()[0]).toContain('Riesgo medio');
  });

  it('should say no student matches when the filters leave nobody', async () => {
    openCourse();
    await answer(
      panel({
        students: [student({ studentId: 'green-01', riskLevel: 'GREEN' })],
        riskDistribution: { GREEN: 1 },
      }),
    );

    pickFilter('Riesgo alto');

    expect(element().textContent).toContain('Ningún alumno con esos filtros');
    expect(listedNames()).toEqual([]);
  });

  it('should go back to every student when the first item of the menu is picked', async () => {
    openCourse();
    await answer(panel());
    pickFilter('Riesgo alto');

    pickFilter('Todos');

    expect(listedNames().length).toBe(3);
  });

  it('should announce how many students the filter leaves', async () => {
    openCourse();
    await answer(panel());

    pickFilter('Riesgo alto');
    await settle();

    expect(element().querySelector('p.visually-hidden[aria-live="polite"]')?.textContent).toContain(
      'Mostrando 1 de 3 alumnos.',
    );
  });

  it('should start again from every student when another course is requested', async () => {
    openCourse();
    await answer(panel());
    pickFilter('Riesgo alto');

    fixture.componentRef.setInput('courseId', 'CURS-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.filter()).toBe('ALL');
    http
      .expectOne('/api/backoffice/reports/courses/CURS-2/teacher')
      .flush(panel({ courseId: 'CURS-2' }));
  });

  it('should open the detail of a student with the data the panel has', async () => {
    openCourse();
    await answer(
      panel({
        students: [
          student({
            studentId: 'red-0001',
            riskLevel: 'RED',
            attempts: 10,
            passed: 4,
            failed: 6,
            livesExhausted: 3,
            riskFactors: 'INACTIVITY_GT_10_DAYS',
          }),
        ],
        riskDistribution: { RED: 1 },
      }),
    );

    openDetailOf(0);

    expect(dialog()?.getAttribute('aria-label')).toBe('Rosa Rojo');
    const text = dialog()?.textContent ?? '';
    expect(text).toContain('red-0001@alumnos.frc.utn.edu.ar');
    expect(text).not.toContain('Identificador');
    expect(text).toContain('4 aprobados');
    expect(text).toContain('6 fallidos');
    expect(text).toContain('Se quedó sin vidas 3 veces.');
    expect(text).toContain('Más de 10 días sin actividad');
  });

  it('should close the detail', async () => {
    openCourse();
    await answer(panel());
    openDetailOf(0);

    dialog()?.querySelector<HTMLButtonElement>('.tpi-drawer-head button')?.click();
    fixture.detectChanges();

    expect(dialog()).toBeNull();
  });

  it('should keep the detail open when a filter hides that student from the table', async () => {
    openCourse();
    await answer(panel());
    openDetailOf(0);

    pickFilter('Riesgo bajo');

    expect(dialog()?.getAttribute('aria-label')).toBe('Rosa Rojo');
  });

  it('should close the detail when another course is requested', async () => {
    openCourse();
    await answer(panel());
    openDetailOf(0);

    fixture.componentRef.setInput('courseId', 'CURS-2');
    fixture.detectChanges();

    expect(dialog()).toBeNull();
    http
      .expectOne('/api/backoffice/reports/courses/CURS-2/teacher')
      .flush(panel({ courseId: 'CURS-2' }));
  });

  it('should count in the summary how many students got worse and how many got better', async () => {
    openCourse();

    await answer(panel());

    const summary = element().querySelector('app-teacher-panel-risk-summary')?.textContent ?? '';
    expect(summary).toContain('Empeoraron');
    expect(summary).toContain('Mejoraron');
    const values = Array.from(element().querySelectorAll('app-teacher-panel-risk-summary li')).map(
      item => item.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(values).toContain('Empeoraron 1');
    expect(values).toContain('Mejoraron 0');
  });

  it('should offer an evolution filter next to the risk filter', async () => {
    openCourse();

    await answer(panel());

    expect(filterMenus()).toEqual(['Riesgo: Todos (3)', 'Evolución: Todos (3)']);
  });

  it('should keep only the students whose risk got worse when that evolution is picked', async () => {
    openCourse();
    await answer(panel());

    pickFilter('Empeoraron', 'Evolución');

    expect(listedNames()).toEqual(['Rosa Rojo']);
    expect(filterMenus()[1]).toContain('Empeoraron');
  });

  it('should combine the risk filter and the evolution filter', async () => {
    openCourse();
    await answer(panel());
    pickFilter('Empeoraron', 'Evolución');

    pickFilter('Riesgo bajo');

    expect(element().textContent).toContain('Ningún alumno con esos filtros');
  });

  it('should leave the evolution of each student to the detail, not the table', async () => {
    openCourse();

    await answer(panel());

    const text = element().querySelector('generic-table')?.textContent ?? '';
    expect(text).not.toContain('Empeoró');
    expect(text).not.toContain('Primera medición');
  });

  it('should start the evolution filter again from everyone when another course is requested', async () => {
    openCourse();
    await answer(panel());
    pickFilter('Empeoraron', 'Evolución');

    fixture.componentRef.setInput('courseId', 'CURS-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.trendFilter()).toBe('ALL');
    http
      .expectOne('/api/backoffice/reports/courses/CURS-2/teacher')
      .flush(panel({ courseId: 'CURS-2' }));
  });

  /** Moves the kit table to the next page, as the user would. */
  function nextPage(): void {
    const buttons = element().querySelectorAll<HTMLButtonElement>(
      'generic-table button.tpi-pg-arrow',
    );
    buttons[1].click();
    fixture.detectChanges();
  }

  /** Current page and last page of the kit pagination, e.g. `2 / 3`; empty when it is not shown. */
  const pageStatus = (): string => {
    const numbers = Array.from(element().querySelectorAll('generic-table button.tpi-num'));
    const current = numbers.find(button => button.getAttribute('aria-current') === 'page');
    const last = numbers[numbers.length - 1];
    return current && last ? `${current.textContent?.trim()} / ${last.textContent?.trim()}` : '';
  };

  it('should go back to the first page of the table when the filter leaves fewer rows', async () => {
    // GIVEN: 25 students on a table of ten per page, and the user looking at page 3
    const many = Array.from({ length: 25 }, (_, index) =>
      student({ studentId: `green-${String(index).padStart(2, '0')}`, riskLevel: 'GREEN' }),
    );
    openCourse();
    await answer(
      panel({
        students: [...many, student({ studentId: 'red-0001', riskLevel: 'RED' })],
        riskDistribution: { RED: 1, GREEN: 25 },
      }),
    );
    nextPage();
    nextPage();
    expect(pageStatus()).toBe('3 / 3');

    // WHEN: the filter leaves a single row
    pickFilter('Riesgo alto');

    // THEN: without the reset the table would be on a page that no longer exists, and empty
    expect(listedNames()).toEqual(['Rosa Rojo']);
  });

  it('should keep the page the user is on when the names arrive after the panel', async () => {
    // GIVEN: the panel is on screen and the user went to page 2 while the directory still loads
    const many = Array.from({ length: 25 }, (_, index) =>
      student({ studentId: `green-${String(index).padStart(2, '0')}`, riskLevel: 'GREEN' }),
    );
    openCourse();
    http.expectOne(PANEL_URL).flush(panel({ students: many, riskDistribution: { GREEN: 25 } }));
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
    nextPage();
    expect(pageStatus()).toBe('2 / 3');

    // WHEN: the directory answers, which rebuilds every row with a name
    answerDirectory([account('green-00', 'Gabriela', 'Verde')]);
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();

    // THEN: the user stays where they were
    expect(pageStatus()).toBe('2 / 3');
  });

  it('should keep showing the panel while it is read again', async () => {
    openCourse();
    await answer(panel());

    element().querySelector<HTMLElement>('.header-actions generic-button')?.click();
    fixture.detectChanges();

    expect(element().querySelector('generic-table')).not.toBeNull();
    expect(element().querySelector('app-teacher-panel-risk-summary')).not.toBeNull();
    expect(element().querySelector('generic-spinner')).toBeNull();
    http.expectOne(PANEL_URL).flush(panel());
    await settle();
  });

  it('should say it is refreshing and not allow a second refresh meanwhile', async () => {
    openCourse();
    await answer(panel());

    const refresh = element().querySelector<HTMLElement>('.header-actions generic-button');
    refresh?.click();
    fixture.detectChanges();

    expect(refresh?.textContent).toContain('Actualizando...');
    expect(refresh?.querySelector('button')?.disabled).toBe(true);
    expect(element().querySelector('p.visually-hidden[aria-live="polite"]')?.textContent).toContain(
      'Actualizando el panel.',
    );
    http.expectOne(PANEL_URL).flush(panel());
    await settle();
    expect(refresh?.textContent).toContain('Actualizar');
  });

  it('should keep the open detail while the panel is read again', async () => {
    openCourse();
    await answer(panel());
    openDetailOf(0);

    element().querySelector<HTMLElement>('.header-actions generic-button')?.click();
    fixture.detectChanges();

    expect(dialog()?.getAttribute('aria-label')).toBe('Rosa Rojo');
    http.expectOne(PANEL_URL).flush(panel());
    await settle();
  });

  it('should count in each filter menu the students the other filter lets through', async () => {
    // GIVEN: three students, only the red one got worse
    openCourse();
    await answer(panel());

    // WHEN: the evolution filter keeps those who got worse
    pickFilter('Empeoraron', 'Evolución');

    // THEN: the risk menu counts only that student, like the table shows
    expect(filterMenus()[0]).toBe('Riesgo: Todos (1)');
    element()
      .querySelector<HTMLElement>('app-teacher-panel-filter-menu button[aria-haspopup="menu"]')
      ?.click();
    fixture.detectChanges();
    const labels = Array.from(element().querySelectorAll('[role="menuitem"]')).map(item =>
      item.textContent?.trim(),
    );
    expect(labels).toEqual([
      '✓ Todos (1)',
      'Riesgo alto (1)',
      'Riesgo medio (0)',
      'Riesgo bajo (0)',
    ]);
  });

  it('should not claim the user only sees their own course while only an ADMIN gets in', async () => {
    await settle();

    expect(element().textContent).not.toContain('Solo ves los datos');
  });

  it('should say the course has no students instead of an empty table', async () => {
    openCourse();

    await answer(panel({ students: [], riskDistribution: {} }));

    expect(element().textContent).toContain('Sin alumnos con datos');
    expect(element().querySelector('generic-table')).toBeNull();
    expect(element().querySelector('app-teacher-panel-filter-menu')).toBeNull();
  });

  it('should show a plain message and no data on a 403', async () => {
    openCourse();

    await fail(403);

    const text = element().textContent ?? '';
    expect(text).toContain('Sin acceso a este curso');
    expect(text).not.toContain('denied by rule X');
    expect(element().querySelector('generic-table')).toBeNull();
    expect(element().querySelector('app-teacher-panel-risk-summary')).toBeNull();
    expect(element().querySelector('app-teacher-panel-filter-menu')).toBeNull();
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

    http.expectOne(PANEL_URL).flush(panel());
    await settle();
    expect(listedNames().length).toBe(3);
  });

  it('should announce the failure to screen readers', async () => {
    openCourse();

    await fail(403);

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Sin acceso a este curso',
    );
  });

  it('should treat a course made of spaces as no course and request nothing', async () => {
    fixture.componentRef.setInput('courseId', '   ');
    await settle();

    expect(element().textContent).toContain('Elegí un curso');
    http.expectNone(() => true);
  });

  it('should read the panel again, and only the panel, when the user asks to refresh', async () => {
    openCourse();
    await answer(panel());

    const refresh = element().querySelector<HTMLElement>('.header-actions generic-button');
    refresh?.click();
    fixture.detectChanges();

    http
      .expectOne(PANEL_URL)
      .flush(panel({ students: [student({ studentId: 'red-0001', riskLevel: 'RED' })] }));
    await settle();
    expect(listedNames()).toEqual(['Rosa Rojo']);
  });

  it('should navigate to the panel of the course the user asks for', () => {
    // GIVEN / WHEN
    fixture.componentInstance.onCourseSelected('CURS-9');

    // THEN
    expect(navigate).toHaveBeenCalledWith(['/admin/reports/teacher', 'CURS-9']);
  });

  it('should not ask an ADMIN for their cohorts, which T02 answers with a 403', async () => {
    // GIVEN
    TestBed.inject(TokenStoreService).setFromMe(meWithRole('ADMIN'));

    // WHEN
    await settle();

    // THEN: no request at all, so no error toast; the course is typed as before
    http.expectNone(req => req.url.startsWith(MY_COURSES_URL));
    expect(element().querySelector('app-teacher-panel-course-form generic-input')).not.toBeNull();
  });

  describe('course picker', () => {
    // A role T02 serves `/course-cohorts/me` to.
    beforeEach(() => {
      TestBed.inject(TokenStoreService).setFromMe(meWithRole('PROFESSOR'));
    });

    /** Texts of the options of the kit select, without its placeholder. */
    const optionTexts = (): string[] =>
      Array.from(element().querySelectorAll('generic-select option'))
        .filter(option => (option as HTMLOptionElement).value !== '')
        .map(option => option.textContent?.trim() ?? '');

    it('should ask for the courses of the user once, whatever the route', async () => {
      // GIVEN / WHEN
      fixture.detectChanges();

      // THEN: one request, every status, one page big enough for anyone
      const request = http.expectOne(req => req.url.startsWith(MY_COURSES_URL));
      expect(request.request.url).toContain('page=0');
      expect(request.request.url).toContain('size=100');
      expect(request.request.url).not.toContain('status=');
      request.flush(cohortPage([]));
      await settle();
    });

    it('should offer the courses of the user in a list, running ones first', async () => {
      // GIVEN
      fixture.detectChanges();
      answerMyCourses([
        cohort({ id: 'OLD', courseBaseName: 'Programación III', status: 'ARCHIVED' }),
        cohort({ id: 'CURS-1', courseBaseName: 'Programación IV' }),
      ]);

      // WHEN
      await settle();

      // THEN
      expect(optionTexts()).toEqual([
        'Programación IV · En curso · 03/08/2026 – 27/11/2026',
        'Programación III · Finalizado · 03/08/2026 – 27/11/2026',
      ]);
      expect(element().querySelector('app-teacher-panel-course-form generic-input')).toBeNull();
      expect(element().textContent).toContain('Elegí uno de tus cursos o indicá su identificador');
    });

    it('should keep the typed identifier when the user has no courses', async () => {
      // GIVEN / WHEN: settle() answers with no courses
      await settle();

      // THEN
      const form = element().querySelector('app-teacher-panel-course-form');
      expect(form?.querySelector('generic-input')).not.toBeNull();
      expect(form?.querySelector('generic-select')).toBeNull();
      expect(element().textContent).toContain(
        'Indicá el identificador del curso para ver el panel de sus alumnos.',
      );
    });

    it('should keep the typed identifier, and the panel working, when the courses cannot be read', async () => {
      // GIVEN
      openCourse();
      http
        .expectOne(req => req.url.startsWith(MY_COURSES_URL))
        .flush({ message: 'down' }, { status: 503, statusText: 'x' });

      // WHEN
      await answer(panel());

      // THEN
      expect(element().querySelector('app-teacher-panel-course-form generic-input')).not.toBeNull();
      expect(element().textContent).toContain('Panel cargado. Mostrando 3 de 3 alumnos.');
    });

    it('should navigate to the panel of the course picked in the list', async () => {
      // GIVEN
      fixture.detectChanges();
      answerMyCourses([cohort({ id: 'CURS-5' })]);
      await settle();
      const select = element().querySelector<HTMLSelectElement>('generic-select select');
      if (!select) {
        throw new Error('The kit select was not rendered');
      }

      // WHEN
      select.value = 'CURS-5';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      element()
        .querySelector<HTMLButtonElement>('app-teacher-panel-course-form button[type="submit"]')
        ?.click();

      // THEN
      expect(navigate).toHaveBeenCalledWith(['/admin/reports/teacher', 'CURS-5']);
    });
  });

  // --- HU12 states, course scope and semaphore cases the specs above do not reach ---

  const PANEL_2_URL = '/api/backoffice/reports/courses/CURS-2/teacher';

  const liveStatus = (): string =>
    element().querySelector('p.visually-hidden[aria-live="polite"]')?.textContent?.trim() ?? '';

  /** Every card of the summary as one line of text: its label and its value. */
  const summaryCards = (): string[] =>
    Array.from(element().querySelectorAll('app-teacher-panel-risk-summary li')).map(item =>
      (item.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );

  /** Academic status shown in the table, in order. */
  const listedStatuses = (): string[] =>
    Array.from(element().querySelectorAll('generic-table tbody tr td:nth-child(4)')).map(cell =>
      (cell.textContent ?? '').trim(),
    );

  const retryButton = (): HTMLElement | null =>
    element().querySelector<HTMLElement>('generic-callout generic-button');

  function clickRefresh(): void {
    element().querySelector<HTMLElement>('.header-actions generic-button')?.click();
    fixture.detectChanges();
  }

  /** The real field of the course form. */
  function courseField(): HTMLInputElement {
    const input = element().querySelector<HTMLInputElement>('app-teacher-panel-course-form input');
    if (!input) {
      throw new Error('The course field was not rendered');
    }
    return input;
  }

  function submitCourse(value: string): void {
    const input = courseField();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element()
      .querySelector<HTMLButtonElement>('app-teacher-panel-course-form generic-button button')
      ?.click();
    fixture.detectChanges();
  }

  it('should show a spinner and announce the loading while the panel is first read', async () => {
    // GIVEN / WHEN: the request is out and nothing answered yet
    openCourse();

    // THEN
    expect(element().querySelector('generic-spinner')).not.toBeNull();
    expect(liveStatus()).toBe('Cargando el panel del curso.');
    expect(element().textContent).not.toContain('Elegí un curso');
    expect(element().querySelector('.header-actions')).toBeNull();
    expect(element().querySelector('app-teacher-panel-risk-summary')).toBeNull();
    expect(element().querySelector('generic-table')).toBeNull();

    await answer(panel());
    expect(element().querySelector('generic-spinner')).toBeNull();
  });

  it('should offer neither the freshness nor a refresh while there is no course', async () => {
    await settle();

    expect(element().querySelector('.header-actions')).toBeNull();
    expect(liveStatus()).toBe('');
  });

  it('should say the identifier is invalid on a 400', async () => {
    openCourse();

    await fail(400);

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Identificador de curso inválido',
    );
    expect(element().textContent).not.toContain('denied by rule X');
  });

  for (const status of [400, 404]) {
    it(`should not offer a retry on a ${status}, which would answer the same again`, async () => {
      openCourse();

      await fail(status);

      expect(element().querySelector('[role="alert"]')).not.toBeNull();
      expect(retryButton()).toBeNull();
      expect(element().querySelector('.header-actions')).toBeNull();
    });
  }

  it('should offer a retry when the request never got an answer', async () => {
    openCourse();

    http.expectOne(PANEL_URL).error(new ProgressEvent('error'));
    answerDirectory();
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo cargar el panel',
    );
    expect(retryButton()).not.toBeNull();
  });

  it('should keep the failure and the retry on screen when the retry fails too', async () => {
    openCourse();
    await fail(500);

    retryButton()?.click();
    fixture.detectChanges();
    http.expectOne(PANEL_URL).flush({ message: 'still down' }, { status: 503, statusText: 'x' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo cargar el panel',
    );
    expect(retryButton()).not.toBeNull();
    expect(element().querySelector('generic-table')).toBeNull();
  });

  it('should leave the failure to the alert and not repeat it in the polite region', async () => {
    openCourse();

    await fail(500);

    const alert = element().querySelector('[role="alert"]');
    expect(alert?.querySelector('strong')?.textContent).toBe('No se pudo cargar el panel.');
    expect(alert?.textContent).toContain('Podés intentar de nuevo.');
    expect(liveStatus()).toBe('');
  });

  it('should show the failure and a retry when reading the panel again fails', async () => {
    // GIVEN: a panel on screen
    openCourse();
    await answer(panel());

    // WHEN: the refresh is answered with an error
    clickRefresh();
    http.expectOne(PANEL_URL).flush({ message: 'down' }, { status: 500, statusText: 'x' });
    await settle();

    // THEN
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo cargar el panel',
    );
    expect(retryButton()).not.toBeNull();
  });

  it('should take the previous course off the screen as soon as another one is requested', async () => {
    // GIVEN: the panel of CURS-1
    openCourse();
    await answer(panel());

    // WHEN: another course is asked for and has not answered yet
    openCourse('CURS-2');

    // THEN: no student of CURS-1 is shown under the name of CURS-2
    expect(listedNames()).toEqual([]);
    expect(element().querySelector('app-teacher-panel-risk-summary')).toBeNull();
    expect(element().querySelector('generic-spinner')).not.toBeNull();
    http.expectOne(PANEL_2_URL).flush(panel({ courseId: 'CURS-2' }));
    await settle();
  });

  it('should show no data of the previous course when the next one answers 403', async () => {
    // GIVEN: a professor looking at their own course
    openCourse();
    await answer(panel());

    // WHEN: they ask for a course that is not theirs
    openCourse('CURS-2');
    http.expectOne(PANEL_2_URL).flush({ message: 'denied' }, { status: 403, statusText: 'x' });
    await settle();

    // THEN
    const text = element().textContent ?? '';
    expect(text).toContain('Sin acceso a este curso');
    expect(text).not.toContain('Rosa Rojo');
    expect(text).not.toContain('red-0001');
    expect(element().querySelector('generic-table')).toBeNull();
    expect(element().querySelector('app-teacher-panel-risk-summary')).toBeNull();
    expect(element().querySelector('app-teacher-panel-filter-menu')).toBeNull();
  });

  it('should show the students of the new course without asking for the directory again', async () => {
    openCourse();
    await answer(panel());

    openCourse('CURS-2');
    http.expectOne(PANEL_2_URL).flush(
      panel({
        courseId: 'CURS-2',
        students: [student({ courseId: 'CURS-2', studentId: 'yellow01', riskLevel: 'YELLOW' })],
        riskDistribution: { YELLOW: 1 },
      }),
    );
    await settle();

    expect(listedNames()).toEqual(['Yago Amarillo']);
    expect(liveStatus()).toBe('Panel cargado. Mostrando 1 de 1 alumnos.');
    http.expectNone(USERS_URL);
  });

  it('should warn that the data is out of date when a source is behind', async () => {
    openCourse();

    await answer(
      panel({
        freshness: {
          asOf: '2026-10-04T10:00:00Z',
          stale: true,
          thresholdMinutes: 15,
          sources: [
            {
              sourceTeam: 'T03',
              status: 'FRESH',
              lastEventAt: '2026-10-04T10:00:00Z',
              minutesSinceLastEvent: 2,
            },
            {
              sourceTeam: 'T05',
              status: 'STALE',
              lastEventAt: '2026-10-04T09:18:00Z',
              minutesSinceLastEvent: 42,
            },
          ],
        },
      }),
    );

    expect(element().querySelector('app-freshness-header-badge')?.textContent).toContain(
      'Datos desactualizados',
    );
  });

  it('should show in the summary the counts of the backend aggregate and the students listed', async () => {
    openCourse();

    await answer(panel({ riskDistribution: { RED: 7, YELLOW: 2 } }));

    expect(summaryCards().slice(0, 4)).toEqual([
      'Alumnos 3',
      'Riesgo alto 7',
      'Riesgo medio 2',
      'Riesgo bajo 0',
    ]);
  });

  it('should list a student without a computed risk last, and only under everyone', async () => {
    // GIVEN: one student whose risk the backend has not computed yet
    openCourse();
    await answer(
      panel({
        students: [
          student({ studentId: 'green-01', riskLevel: null }),
          student({ studentId: 'yellow01', riskLevel: 'YELLOW' }),
          student({ studentId: 'red-0001', riskLevel: 'RED' }),
        ],
        riskDistribution: { RED: 1, YELLOW: 1 },
      }),
    );

    // THEN: last in the urgency order, and named in words
    expect(listedNames()).toEqual(['Rosa Rojo', 'Yago Amarillo', 'Gabriela Verde']);
    expect(listedStatuses()).toEqual(['Riesgo alto', 'Riesgo medio', 'Sin calcular']);
    expect(filterMenus()[0]).toBe('Riesgo: Todos (3)');

    // WHEN / THEN: no level of the filter lists that student
    pickFilter('Riesgo alto');
    expect(listedNames()).toEqual(['Rosa Rojo']);
    pickFilter('Riesgo medio');
    expect(listedNames()).toEqual(['Yago Amarillo']);
    pickFilter('Riesgo bajo');
    expect(listedNames()).toEqual([]);
  });

  it('should keep only the students measured for the first time when that evolution is picked', async () => {
    openCourse();
    await answer(panel());

    pickFilter('Primera medición', 'Evolución');
    await settle();

    expect(listedNames()).toEqual(['Yago Amarillo', 'Gabriela Verde']);
    expect(liveStatus()).toBe('Panel cargado. Mostrando 2 de 3 alumnos.');
  });

  it('should announce that nobody is shown when the filters leave no student', async () => {
    openCourse();
    await answer(panel());

    pickFilter('Mejoraron', 'Evolución');
    await settle();

    expect(element().textContent).toContain('Ningún alumno con esos filtros');
    expect(liveStatus()).toBe('Panel cargado. Mostrando 0 de 3 alumnos.');
    expect(filterMenus().length).toBe(2);
  });

  it('should announce every student, not only the page on screen', async () => {
    const eleven = Array.from({ length: 11 }, (_, index) =>
      student({ studentId: `green-${String(index).padStart(2, '0')}`, riskLevel: 'GREEN' }),
    );
    openCourse();

    await answer(panel({ students: eleven, riskDistribution: { GREEN: 11 } }));

    expect(pageStatus()).toBe('1 / 2');
    expect(liveStatus()).toBe('Panel cargado. Mostrando 11 de 11 alumnos.');
  });

  it('should close the detail when the panel read again no longer has that student', async () => {
    // GIVEN: the detail of the red student is open
    openCourse();
    await answer(panel());
    openDetailOf(0);

    // WHEN: the refreshed panel comes without them
    clickRefresh();
    http
      .expectOne(PANEL_URL)
      .flush(
        panel({ students: [student({ studentId: 'green-01' })], riskDistribution: { GREEN: 1 } }),
      );
    await settle();

    // THEN
    expect(dialog()).toBeNull();
  });

  it('should open no detail for a table action other than Detail', async () => {
    openCourse();
    await answer(panel());

    // Calls the component only because the kit table renders no other action to click.
    // Not a pattern to copy: every other spec of this page drives the DOM.
    fixture.componentInstance.onTableAction({
      row: { id: 'red-0001' },
      action: { id: 'another-action', label: 'Another' },
    });
    fixture.detectChanges();

    expect(dialog()).toBeNull();
  });

  it('should show the course of the route, trimmed, in the course field', async () => {
    fixture.componentRef.setInput('courseId', '  CURS-1  ');
    fixture.detectChanges();

    await answer(panel());

    expect(courseField().value).toBe('CURS-1');
  });

  it('should navigate to the course typed in the form, without its spaces', async () => {
    await settle();

    submitCourse('  CURS-9 ');

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/admin/reports/teacher', 'CURS-9']);
  });
});
