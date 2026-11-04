import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { environment } from '../../../../../../../environments/environment';
import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { UserLookup, UserLookupService } from '../../../../data-access/user-lookup.service';
import { ALERT_THRESHOLDS_ENDPOINT, ALERTS_ENDPOINT } from '../../data-access/alerts.models';
import { ALERTS_VIEW_KEY } from '../../ui/active-alerts-list/active-alerts-list.component';
import { AlertNotifyModalComponent } from '../../ui/alert-notify-modal/alert-notify-modal.component';
import { AlertsPageComponent } from './alerts-page.component';

const API = environment.apiUrl;
const ALERTS_URL = `${API}${ALERTS_ENDPOINT}`;

const COURSE = '3f2b6c1e-9a7d-4e21-8b5f-0c6d2a1e9f44';
const OTHER_COURSE = '7a1d0c55-2b6e-4f0a-9d3c-5e8f1a2b3c4d';
const COURSE_NAMES = new Map([
  [COURSE, 'Programación IV'],
  [OTHER_COURSE, 'Bases de Datos'],
]);

/** One alert as the backend writes it, in snake_case (BE #194, #195). */
function wireAlert(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'al-course',
    threshold_id: 'th-1',
    indicator: 'FAILURE_RATE',
    course_id: COURSE,
    current_value: 45.5,
    status: 'ACTIVE',
    triggered_at: '2026-10-20T13:00:00Z',
    resolved_at: null,
    details: null,
    duration_minutes: 30,
    notified_at: null,
    notified_by: null,
    dispatched_notices_count: null,
    ...overrides,
  };
}

/** Active alert of a course, active global one, inactive one and one already notified. */
const WIRE_ALERTS = [
  wireAlert({}),
  wireAlert({
    id: 'al-global',
    indicator: 'HIGH_RISK_STUDENTS_RATE',
    course_id: null,
    duration_minutes: null,
  }),
  wireAlert({
    id: 'al-resolved',
    indicator: 'INACTIVITY_DAYS',
    course_id: OTHER_COURSE,
    status: 'RESOLVED',
    resolved_at: '2026-10-21T09:00:00Z',
  }),
  wireAlert({
    id: 'al-notified',
    course_id: OTHER_COURSE,
    notified_at: '2026-10-21T17:30:00Z',
    notified_by: 'admin-1',
    dispatched_notices_count: 3,
  }),
];

/** Teacher panel of the course, as the backend writes it: one student failed, one did not. */
const WIRE_TEACHER_PANEL = {
  course_id: COURSE,
  students: [
    {
      course_id: COURSE,
      student_id: 'stu-1',
      last_activity_at: '2026-10-20T10:00:00Z',
      attempts: 5,
      passed: 1,
      failed: 3,
      lives_exhausted: 1,
      risk_level: 'YELLOW',
      risk_factors: null,
      risk_computed_at: '2026-10-20T11:00:00Z',
      previous_risk_level: 'GREEN',
    },
    {
      course_id: COURSE,
      student_id: 'stu-2',
      last_activity_at: '2026-10-20T10:00:00Z',
      attempts: 2,
      passed: 2,
      failed: 0,
      lives_exhausted: 0,
      risk_level: 'GREEN',
      risk_factors: null,
      risk_computed_at: '2026-10-20T11:00:00Z',
      previous_risk_level: 'GREEN',
    },
  ],
  risk_distribution: { YELLOW: 1, GREEN: 1 },
  course_approval_rate: 50,
  freshness: { as_of: null, stale: false, threshold_minutes: 15, sources: [] },
};

const STUDENT_NAMES = new Map<string, UserLookup>([
  ['stu-1', { id: 'stu-1', firstNames: 'Ana', lastNames: 'Gómez', email: null }],
  ['stu-2', { id: 'stu-2', firstNames: 'Carlos', lastNames: 'Díaz', email: null }],
]);

/**
 * Cross-testing of S3-29 and S3-30 (Regina): the alerts tab and the notice to the students, end
 * to end. The unit specs give the page a stubbed `AlertsService` and the modal a stubbed
 * `HttpGenericService`; this spec runs the real page, the real `AlertsService`, the real list,
 * the real modal and the real case converter, over bodies written the way the backend writes
 * them, and drives the screen with DOM events only.
 */
describe('AlertsPageComponent with the real wire payload (cross-testing S3-29, S3-30)', () => {
  let fixture: ComponentFixture<AlertsPageComponent>;
  let httpTesting: HttpTestingController;

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();
  }

  interface WireAlert {
    readonly status?: string;
  }

  function queryParam(req: { url: string }, key: string): string | null {
    return new URL(req.url, 'http://localhost').searchParams.get(key);
  }

  function pagePayload(content: readonly object[]): object {
    return {
      content,
      page: 0,
      size: 6,
      total_elements: content.length,
    };
  }

  /** Answers the initial reads the page starts with and opens the alerts tab. */
  async function openAlertsTab(alerts: readonly WireAlert[] = WIRE_ALERTS): Promise<void> {
    TestBed.tick();
    httpTesting.expectOne(`${API}${ALERT_THRESHOLDS_ENDPOINT}`).flush([]);
    httpTesting.expectOne(`${ALERTS_URL}/summary`).flush({
      active_alerts: alerts.filter(a => a.status === 'ACTIVE').length,
      manual_alerts: 0,
    });
    await settle();
    root().querySelector<HTMLButtonElement>('#alerts-tabs-tab-alerts')?.click();
    fixture.detectChanges();
    httpTesting
      .expectOne(req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'page') === '0')
      .flush(pagePayload(alerts));
    await settle();
  }

  function cards(): HTMLElement[] {
    return Array.from(root().querySelectorAll<HTMLElement>('.alert-card'));
  }

  function cardOf(indicatorAndCourse: string): HTMLElement | undefined {
    return cards().find(card => (card.textContent ?? '').includes(indicatorAndCourse));
  }

  function typeSearch(text: string): void {
    const input = root().querySelector<HTMLInputElement>('.filter-search input');
    if (!input) {
      throw new Error('The search box is not on screen');
    }
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function clickStatus(label: string): void {
    const button = Array.from(
      root().querySelectorAll<HTMLButtonElement>('.filter-status button'),
    ).find(candidate => (candidate.textContent ?? '').trim() === label);
    button?.click();
    fixture.detectChanges();
  }

  function dialog(): HTMLElement | null {
    return root().querySelector<HTMLElement>('app-alert-notify-modal [role="dialog"]');
  }

  function dialogButton(label: string): HTMLButtonElement | undefined {
    return Array.from(
      root().querySelectorAll<HTMLButtonElement>('app-alert-notify-modal .modal-actions button'),
    ).find(button => (button.textContent ?? '').trim() === label);
  }

  /** Opens the notice of the active alert of the course, as the admin clicks its button. */
  async function openNotice(): Promise<void> {
    cardOf('Programación IV')?.querySelector<HTMLButtonElement>('.notify-button button')?.click();
    await settle();
  }

  beforeEach(() => {
    try {
      localStorage.removeItem(ALERTS_VIEW_KEY);
    } catch {
      // Without storage the list starts as cards anyway.
    }
    const courseLookup = { names: signal(COURSE_NAMES), request: vi.fn() };
    const userLookup = {
      users: signal(STUDENT_NAMES),
      unknown: signal<ReadonlySet<string>>(new Set()),
      failed: signal<ReadonlySet<string>>(new Set()),
      pending: signal(false),
      request: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [AlertsPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        provideSystemSettingsTesting(),
        {
          provide: AdminCourseCatalogService,
          useValue: { names: signal(COURSE_NAMES), entries: signal([]), ensureLoaded: vi.fn() },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => capability === 'manageAlertThresholds',
          },
        },
      ],
    })
      .overrideComponent(AlertsPageComponent, {
        set: {
          providers: [
            { provide: CourseLookupService, useValue: courseLookup },
            { provide: UserLookupService, useValue: userLookup },
          ],
        },
      })
      .overrideComponent(AlertNotifyModalComponent, {
        set: { providers: [{ provide: UserLookupService, useValue: userLookup }] },
      });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AlertsPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    try {
      fixture?.destroy();
      httpTesting.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  describe('#1757: the thresholds tab', () => {
    function wireThreshold(id: string): Record<string, unknown> {
      return {
        id,
        indicator: 'FAILURE_RATE',
        course_id: COURSE,
        min_value: null,
        max_value: 40,
        enabled: true,
        duration_minutes: 30,
        created_at: '2026-10-20T13:00:00Z',
        updated_at: null,
      };
    }

    function thresholdsCount(): string | undefined {
      return root().querySelector('#alerts-tabs-tab-thresholds .tpi-count')?.textContent?.trim();
    }

    it('keeps its thresholds and their count after leaving the tab and while they reload on return', async () => {
      // GIVEN the thresholds tab loaded two thresholds
      TestBed.tick();
      httpTesting
        .expectOne(`${API}${ALERT_THRESHOLDS_ENDPOINT}`)
        .flush([wireThreshold('th-1'), wireThreshold('th-2')]);
      httpTesting.expectOne(`${ALERTS_URL}/summary`).flush({ active_alerts: 0, manual_alerts: 0 });
      await settle();
      expect(thresholdsCount()).toBe('2');

      // WHEN the admin goes to the alerts tab
      root().querySelector<HTMLButtonElement>('#alerts-tabs-tab-alerts')?.click();
      fixture.detectChanges();
      httpTesting
        .expectOne(req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'page') === '0')
        .flush(pagePayload([]));
      await settle();

      // THEN the count stays, and coming back keeps it while the thresholds are read again
      expect(thresholdsCount()).toBe('2');
      root().querySelector<HTMLButtonElement>('#alerts-tabs-tab-thresholds')?.click();
      fixture.detectChanges();
      expect(thresholdsCount()).toBe('2');
      httpTesting
        .expectOne(`${API}${ALERT_THRESHOLDS_ENDPOINT}`)
        .flush([wireThreshold('th-1'), wireThreshold('th-2'), wireThreshold('th-3')]);
      await settle();
      expect(thresholdsCount()).toBe('3');
    });
  });

  describe('S3-29: the alert cards', () => {
    it('reads the snake_case alerts into one card each, with status, course name and duration', async () => {
      // GIVEN / WHEN
      await openAlertsTab();

      // THEN: compared as a set, since the list decides the order on screen
      expect(cards()).toHaveLength(4);
      const badges = cards()
        .map(
          card =>
            `${card.querySelector('.alert-status-badge')?.textContent?.trim()} · ${card.querySelector('.alert-course-badge')?.textContent?.trim()}`,
        )
        .sort();
      expect(badges).toEqual([
        'Activa · Bases de Datos',
        'Activa · Global',
        'Activa · Programación IV',
        'Inactiva · Bases de Datos',
      ]);
      const course = cardOf('Programación IV')?.textContent ?? '';
      expect(course).toContain('45.5 %');
      expect(course).toContain('30 min');
    });

    it('never shows the id of a course, a threshold or an alert', async () => {
      // GIVEN / WHEN
      await openAlertsTab();

      // THEN
      const text = root().querySelector('app-active-alerts-list')?.textContent ?? '';
      for (const id of [COURSE, OTHER_COURSE, 'th-1', 'al-course', 'admin-1']) {
        expect(text).not.toContain(id);
      }
    });

    it('counts in the tab only the alerts that are still active', async () => {
      // GIVEN / WHEN
      await openAlertsTab();

      // THEN
      const count = root().querySelector('#alerts-tabs-tab-alerts .tpi-count')?.textContent;
      expect(count?.trim()).toBe('3');
    });

    it('finds alerts by indicator and by course name, ignoring accents and case', async () => {
      // GIVEN
      await openAlertsTab();

      // WHEN
      typeSearch('REPROBACION');
      httpTesting
        .expectOne(req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'q') === 'reprobacion')
        .flush(pagePayload([WIRE_ALERTS[0], WIRE_ALERTS[3]]));
      await settle();
      const byIndicator = cards().length;

      typeSearch('bases de datos');
      httpTesting
        .expectOne(
          req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'q') === 'bases de datos',
        )
        .flush(pagePayload([WIRE_ALERTS[2], WIRE_ALERTS[3]]));
      await settle();
      const byCourse = cards().length;

      // THEN
      expect(byIndicator).toBe(2);
      expect(byCourse).toBe(2);
    });

    it('narrows the list by status and clears every filter from the empty result', async () => {
      // GIVEN
      await openAlertsTab();

      // WHEN
      clickStatus('Inactivas');
      httpTesting
        .expectOne(
          req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'status') === 'RESOLVED',
        )
        .flush(pagePayload([WIRE_ALERTS[2]]));
      await settle();
      const inactive = cards().map(card => card.querySelector('h3')?.textContent?.trim());

      typeSearch('no existe');
      httpTesting
        .expectOne(req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'q') === 'no existe')
        .flush(pagePayload([]));
      await settle();
      const emptyState = root().querySelector('generic-empty-state')?.textContent ?? '';

      root().querySelector<HTMLButtonElement>('generic-empty-state generic-button button')?.click();
      fixture.detectChanges();
      httpTesting
        .expectOne(
          req =>
            req.url.startsWith(ALERTS_URL) &&
            !queryParam(req, 'q') &&
            queryParam(req, 'status') === 'ACTIVE',
        )
        .flush(pagePayload(WIRE_ALERTS));
      await settle();

      // THEN
      expect(inactive).toEqual(['Días de inactividad']);
      expect(emptyState).toContain('Sin resultados');
      expect(cards()).toHaveLength(4);
    });
  });

  describe('S3-30: the notice to the students', () => {
    it('offers the notice only on an active alert of a course that was not notified', async () => {
      // GIVEN / WHEN
      await openAlertsTab();

      // THEN
      const withButton = cards().filter(card => card.querySelector('.notify-button'));
      expect(withButton).toHaveLength(1);
      expect(withButton[0].textContent).toContain('Programación IV');
      expect(cardOf('Global')?.textContent).toContain(
        'Las alertas globales no se notifican a alumnos.',
      );
      const notified = root().querySelector<HTMLButtonElement>(
        '.alert-card .notified-button button',
      );
      expect(notified?.disabled).toBe(true);
      expect(notified?.textContent).toContain('Notificación enviada el');
    });

    it('lists by name the students the alert is about, read from the snake_case teacher panel', async () => {
      // GIVEN
      await openAlertsTab();

      // WHEN
      await openNotice();
      httpTesting
        .expectOne(`${API}/backoffice/reports/courses/${COURSE}/teacher`)
        .flush(WIRE_TEACHER_PANEL);
      await settle();

      // THEN
      expect(dialog()?.getAttribute('aria-label')).toBe('Notificar alumnos en riesgo');
      const students = Array.from(root().querySelectorAll('.student-item .student-name')).map(
        item => item.textContent?.trim(),
      );
      expect(students).toEqual(['Ana Gómez']);
      const modalText = dialog()?.textContent ?? '';
      expect(modalText).toContain('Programación IV');
      expect(modalText).not.toContain('stu-1');
      expect(modalText).not.toContain(COURSE);
    });

    it('sends the notice in snake_case, then blocks the alert once the backend marks it notified', async () => {
      // GIVEN
      await openAlertsTab();
      await openNotice();
      httpTesting
        .expectOne(`${API}/backoffice/reports/courses/${COURSE}/teacher`)
        .flush(WIRE_TEACHER_PANEL);
      await settle();
      const textarea = root().querySelector<HTMLTextAreaElement>('app-alert-notify-modal textarea');
      textarea!.value = '  Recordatorio de tutorías  ';
      textarea!.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      // WHEN
      dialogButton('Enviar notificación')?.click();
      const notice = httpTesting.expectOne(`${ALERTS_URL}/al-course/notify`);
      const body: unknown = notice.request.body;
      notice.flush(wireAlert({ notified_at: '2026-10-23T12:00:00Z', notified_by: 'admin-1' }));
      // The page reads the alerts again at once: answer it before waiting for the page to settle.
      TestBed.tick();
      httpTesting
        .expectOne(req => req.url.startsWith(ALERTS_URL) && queryParam(req, 'page') === '0')
        .flush(
          pagePayload([
            wireAlert({ notified_at: '2026-10-23T12:00:00Z', notified_by: 'admin-1' }),
            ...WIRE_ALERTS.slice(1),
          ]),
        );
      await settle();

      // THEN
      expect(notice.request.method).toBe('POST');
      expect(body).toEqual({ student_ids: ['stu-1'], reason: 'Recordatorio de tutorías' });
      expect(dialog()).toBeNull();
      expect(root().querySelector('generic-callout')?.textContent).toContain(
        'Notificación enviada a los alumnos afectados.',
      );
      const card = cardOf('Programación IV');
      expect(card?.querySelector('.notify-button')).toBeNull();
      expect(card?.querySelector<HTMLButtonElement>('.notified-button button')?.disabled).toBe(
        true,
      );
    });

    it('keeps the notice open and the alert notifiable when the backend fails', async () => {
      // GIVEN
      await openAlertsTab();
      await openNotice();
      httpTesting
        .expectOne(`${API}/backoffice/reports/courses/${COURSE}/teacher`)
        .flush(WIRE_TEACHER_PANEL);
      await settle();

      // WHEN
      dialogButton('Enviar notificación')?.click();
      httpTesting
        .expectOne(`${ALERTS_URL}/al-course/notify`)
        .flush(
          { status: 500, error: 'Internal Server Error', message: 'boom' },
          { status: 500, statusText: 'Internal Server Error' },
        );
      await settle();

      // THEN
      expect(dialog()).not.toBeNull();
      expect(dialogButton('Enviar notificación')?.disabled).toBe(false);
      // The failure shows inside the open modal (the request skips the toast and the banner),
      // not behind it on the page.
      expect(dialog()?.querySelector('generic-callout[tone="danger"]')?.textContent).toContain(
        'No se pudieron enviar los mensajes a los alumnos afectados. Comprobá el estado del servicio de notificaciones y probá de nuevo.',
      );
      expect(root().querySelectorAll('generic-callout[tone="danger"]').length).toBe(1);
      expect(cardOf('Programación IV')?.querySelector('.notify-button')).not.toBeNull();
    });

    it('never notifies the whole cohort just because the teacher panel cannot be read', async () => {
      // GIVEN
      await openAlertsTab();
      await openNotice();
      httpTesting
        .expectOne(`${API}/backoffice/reports/courses/${COURSE}/teacher`)
        .flush(
          { status: 503, error: 'Service Unavailable', message: 'down' },
          { status: 503, statusText: 'Service Unavailable' },
        );
      await settle();
      const shown = dialog()?.textContent ?? '';

      // WHEN
      dialogButton('Enviar notificación')?.click();
      await settle();

      // THEN: without the students nothing is sent (no body would mean "the whole cohort")
      expect(shown).toContain('No se pudieron cargar los alumnos afectados');
      expect(shown).not.toContain('Se notificará a los alumnos activos de la cohorte.');
      httpTesting.expectNone(`${ALERTS_URL}/al-course/notify`);
    });
  });
});
