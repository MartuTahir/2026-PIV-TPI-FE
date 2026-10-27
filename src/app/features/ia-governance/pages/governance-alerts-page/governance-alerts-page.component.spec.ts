import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  ApiError,
  ProblemDetails,
  problemSlug,
} from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import {
  GovernanceAlertsQuery,
  IaGovernanceAlert,
  IaGovernanceAlertsResponse,
} from '../../data-access/ia-governance.models';
import { IaGovernanceService } from '../../data-access/ia-governance.service';
import { CourseLookupService } from '../../../admin/data-access/course-lookup.service';
import { GovernanceAlertsPageComponent } from './governance-alerts-page.component';

function alert(overrides: Partial<IaGovernanceAlert> = {}): IaGovernanceAlert {
  return {
    id: 'alert-1',
    recipientId: 'docente-1',
    recipientType: 'DOCENTE',
    eventType: 'CURSO_SIN_CALIBRACION',
    courseId: 'course-1',
    deviationMetric: null,
    severity: 'CRITICA',
    targetUrl: '/admin/ia-governance/calibration/course-1',
    eventDate: '2026-03-08T04:00:00Z',
    read: false,
    readAt: null,
    createdAt: '2026-03-08T05:30:00Z',
    ...overrides,
  };
}

/** Builds the error as the auth interceptor hands it over for a `problem+json` answer. */
function apiError(overrides: Partial<ProblemDetails> = {}): ApiError {
  const problem: ProblemDetails = {
    type: 'about:blank',
    title: 'Internal Server Error',
    status: 500,
    detail: 'Alert alert-1 could not be updated in notifications-service',
    instance: '/notifications/ia-governance/alerts/alert-1/read',
    requestId: 'req-mark-1',
    ...overrides,
  };
  return new ApiError(problem, problemSlug(problem));
}

const MARK_ERROR =
  'No pudimos marcar la alerta como leída. Volvé a presionar «Marcar como leída»; si sigue fallando, recargá la página.';

function page(items: IaGovernanceAlert[]): IaGovernanceAlertsResponse {
  return { items, page: 0, size: 10, total: items.length, totalPages: 1, hasNext: false };
}

class IaGovernanceServiceStub {
  readonly valueSignal = signal<IaGovernanceAlertsResponse | undefined>(page([alert()]));
  readonly isLoadingSignal = signal(false);
  readonly errorSignal = signal<unknown>(undefined);

  lastQuery: GovernanceAlertsQuery | null = null;
  reloadCalled = false;
  markedAlertId = '';
  markError: unknown = null;

  alertsResource(
    query: () => GovernanceAlertsQuery,
  ): HttpResourceRef<IaGovernanceAlertsResponse | undefined> {
    this.lastQuery = query();

    return {
      // Like the real httpResource of Angular 22, value() throws while the resource is in error.
      value: () => {
        if (this.errorSignal()) {
          throw new Error('Resource is currently in an error state');
        }
        return this.valueSignal();
      },
      hasValue: () => !this.errorSignal() && this.valueSignal() !== undefined,
      isLoading: this.isLoadingSignal,
      error: this.errorSignal,
      status: signal('resolved'),
      reload: () => {
        this.reloadCalled = true;
        return true;
      },
      destroy: () => void 0,
      set: () => void 0,
      update: () => void 0,
    } as unknown as HttpResourceRef<IaGovernanceAlertsResponse | undefined>;
  }

  markAlertAsRead(alertId: string): Observable<void> {
    this.markedAlertId = alertId;
    const error = this.markError;
    return error ? throwError(() => error) : of(undefined);
  }
}

class CourseLookupStub {
  readonly requested: string[] = [];

  request(ids: Iterable<string>): void {
    this.requested.push(...ids);
  }

  label(id: string): string {
    return id === 'course-1' ? 'Programación IV - 2026' : 'Curso sin nombre';
  }
}

describe('GovernanceAlertsPageComponent', () => {
  let fixture: ComponentFixture<GovernanceAlertsPageComponent>;
  let serviceStub: IaGovernanceServiceStub;
  let navigatedTo: string;
  let courseLookup: CourseLookupStub;
  let toastErrors: string[];
  const isAdmin = signal(false);

  beforeEach(async () => {
    serviceStub = new IaGovernanceServiceStub();
    navigatedTo = '';
    courseLookup = new CourseLookupStub();
    toastErrors = [];
    isAdmin.set(false);

    await TestBed.configureTestingModule({
      imports: [GovernanceAlertsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: IaGovernanceService, useValue: serviceStub },
        { provide: TokenStoreService, useValue: { isAdmin } },
        {
          provide: ToastService,
          useValue: {
            error: (title: string): string => {
              toastErrors.push(title);
              return 'toast-1';
            },
          },
        },
        {
          provide: Router,
          useValue: {
            navigateByUrl: (url: string): Promise<boolean> => {
              navigatedTo = url;
              return Promise.resolve(true);
            },
          },
        },
      ],
    })
      .overrideComponent(GovernanceAlertsPageComponent, {
        set: { providers: [{ provide: CourseLookupService, useValue: courseLookup }] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(GovernanceAlertsPageComponent);
    fixture.detectChanges();
  });

  it('asks the backend for the first page without a course filter', () => {
    expect(serviceStub.lastQuery).toEqual({ page: 0, size: 10, courseId: null });
  });

  it('shows the load error with its retry, and no alerts, when the read fails', () => {
    serviceStub.errorSignal.set(apiError({ status: 503, instance: '/x' }));
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Error al cargar las alertas');
    expect(textOf(fixture)).toContain(
      'El servidor no pudo procesar la solicitud de alertas. Por favor, reintentá en unos momentos.',
    );
    expect(fixture.componentInstance.alerts()).toEqual([]);
    expect(textOf(fixture)).not.toContain('Programación IV - 2026');
  });

  it('names the course of each alert instead of showing its id', () => {
    expect(courseLookup.requested).toContain('course-1');
    expect(textOf(fixture)).toContain('Programación IV - 2026');
    expect(textOf(fixture)).not.toContain('course-1');
  });

  it('names the course in the accessible labels of the actions', () => {
    const labels = Array.from(elementOf(fixture).querySelectorAll('generic-button')).map(
      button => button.getAttribute('aria-label') ?? '',
    );

    expect(labels.some(label => label.includes('Programación IV - 2026'))).toBe(true);
    expect(labels.some(label => label.includes('course-1'))).toBe(false);
  });

  it('renders the governance condition of each alert', () => {
    expect(textOf(fixture)).toContain('Curso sin calibración aprobada');
  });

  it('hides the course filter from a docente', () => {
    expect(elementOf(fixture).querySelector('#course-filter')).toBeNull();
  });

  it('offers the course filter to an admin', () => {
    isAdmin.set(true);
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('#course-filter')).not.toBeNull();
  });

  it('marks the alert as read and follows the deep link the backend stamped', () => {
    fixture.componentInstance.onOpenConsole(alert());

    expect(serviceStub.markedAlertId).toBe('alert-1');
    expect(navigatedTo).toBe('/admin/ia-governance/calibration/course-1');
  });

  it('does not re-send the command for an alert already read', () => {
    fixture.componentInstance.onOpenConsole(alert({ read: true }));

    expect(serviceStub.markedAlertId).toBe('');
    expect(navigatedTo).toBe('/admin/ia-governance/calibration/course-1');
  });

  it('reloads the list from the backend after marking an alert as read', () => {
    fixture.componentInstance.onMarkAsRead(alert());

    expect(serviceStub.reloadCalled).toBe(true);
    expect(fixture.componentInstance.operationError()).toBeNull();
  });

  it('reports a failed mark instead of leaving the row silently unread', () => {
    serviceStub.markError = apiError();

    fixture.componentInstance.onMarkAsRead(alert());
    fixture.detectChanges();

    expect(fixture.componentInstance.operationError()).toBe(MARK_ERROR);
    expect(toastErrors).toEqual([MARK_ERROR]);
    expect(textOf(fixture)).toContain('No pudimos actualizar la alerta');
    expect(textOf(fixture)).toContain(MARK_ERROR);
  });

  it('never shows the backend detail of a failed mark', () => {
    serviceStub.markError = apiError();

    fixture.componentInstance.onMarkAsRead(alert());
    fixture.detectChanges();

    expect(textOf(fixture)).not.toContain('notifications-service');
    expect(toastErrors.join(' ')).not.toContain('notifications-service');
  });

  it('shows the agreed text of a known error type when the mark is refused', () => {
    serviceStub.markError = apiError({
      type: 'https://api.tpi.utn/errors/access-denied',
      title: 'Forbidden',
      status: 403,
    });

    fixture.componentInstance.onMarkAsRead(alert());

    expect(fixture.componentInstance.operationError()).toBe(
      'No tenés permisos para realizar esta acción.',
    );
  });

  it('shows the screen text when the mark fails without reaching the server', () => {
    serviceStub.markError = new HttpErrorResponse({ status: 0 });

    fixture.componentInstance.onMarkAsRead(alert());

    expect(fixture.componentInstance.operationError()).toBe(MARK_ERROR);
  });

  it('returns to the first page when the course filter changes', () => {
    fixture.componentInstance.page.set(3);

    fixture.componentInstance.onCourseFilterChange({
      target: { value: ' course-9 ' },
    } as unknown as Event);

    expect(fixture.componentInstance.courseFilter()).toBe('course-9');
    expect(fixture.componentInstance.page()).toBe(0);
  });

  it('clears the filter when the input is emptied', () => {
    fixture.componentInstance.onCourseFilterChange({
      target: { value: '   ' },
    } as unknown as Event);

    expect(fixture.componentInstance.courseFilter()).toBeNull();
  });

  it('does not advance past the last page', () => {
    fixture.componentInstance.onNextPage();

    expect(fixture.componentInstance.page()).toBe(0);
  });

  it('advances while the backend reports another page', () => {
    serviceStub.valueSignal.set({ ...page([alert()]), hasNext: true, totalPages: 2 });
    fixture.detectChanges();

    fixture.componentInstance.onNextPage();

    expect(fixture.componentInstance.page()).toBe(1);
  });

  it('pages with the kit pager, shown only when the alerts do not fit in one page', () => {
    expect(elementOf(fixture).querySelector('generic-pagination')).toBeNull();

    serviceStub.valueSignal.set({ ...page([alert()]), total: 25, totalPages: 3, hasNext: true });
    fixture.detectChanges();

    const pager = elementOf(fixture).querySelector('generic-pagination');
    expect(pager).not.toBeNull();
    pager!.querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(1);
  });

  it('goes back to the last page when the total shrinks below the page on screen', () => {
    serviceStub.valueSignal.set({ ...page([alert()]), total: 25, totalPages: 3, hasNext: true });
    fixture.detectChanges();
    fixture.componentInstance.onPageChange(1);
    fixture.detectChanges();

    serviceStub.valueSignal.set({ ...page([]), total: 8, totalPages: 1, hasNext: false });
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
  });

  it('keeps the pager visible while off the first page, so the user can go back', () => {
    fixture.componentInstance.onPageChange(1);
    serviceStub.valueSignal.set({ ...page([]), total: 5, totalPages: 2 });
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(1);

    expect(elementOf(fixture).querySelector('generic-pagination')).not.toBeNull();
  });

  it('tells an empty inbox apart from a filter that matched nothing', () => {
    serviceStub.valueSignal.set(page([]));
    fixture.detectChanges();

    expect(fixture.componentInstance.emptyDescription()).toBe(
      'No hay cursos con problemas de calibración pendientes.',
    );

    fixture.componentInstance.courseFilter.set('course-9');

    expect(fixture.componentInstance.emptyDescription()).toBe(
      'Ningún curso coincide con el filtro aplicado.',
    );
  });

  it('never reports "página 1 de 0" on an empty list', () => {
    serviceStub.valueSignal.set({ ...page([]), totalPages: 0 });
    fixture.detectChanges();

    expect(fixture.componentInstance.totalPages()).toBe(1);
  });
});
