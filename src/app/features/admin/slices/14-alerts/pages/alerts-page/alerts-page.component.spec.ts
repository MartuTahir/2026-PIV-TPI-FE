import { HttpErrorResponse, HttpResourceRef, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { Alert, AlertThreshold } from '../../data-access/alerts.models';
import { AlertsService } from '../../data-access/alerts.service';
import { AlertsPageComponent } from './alerts-page.component';

class AlertsServiceStub {
  readonly thresholdsSignal: WritableSignal<AlertThreshold[]> = signal<AlertThreshold[]>([
    {
      id: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      minValue: 0,
      maxValue: 30,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    },
  ]);

  readonly thresholdsResource = (): HttpResourceRef<AlertThreshold[] | undefined> =>
    ({
      value: this.thresholdsSignal,
      isLoading: signal(false),
      error: signal(null),
      status: signal('resolved'),
      reload: () => true,
    }) as unknown as HttpResourceRef<AlertThreshold[] | undefined>;

  readonly alertsResource = (): HttpResourceRef<Alert[] | undefined> =>
    ({
      value: signal<Alert[]>([
        {
          id: 'al-1',
          thresholdId: 'th-1',
          indicator: 'FAILURE_RATE',
          courseId: null,
          currentValue: 45,
          status: 'ACTIVE',
          triggeredAt: '2026-10-07T12:00:00Z',
          resolvedAt: null,
          details: null,
        },
      ]),
      isLoading: signal(false),
      error: signal(null),
      status: signal('resolved'),
      reload: () => true,
    }) as unknown as HttpResourceRef<Alert[] | undefined>;

  createThreshold = (): Observable<AlertThreshold> =>
    of({
      id: 'th-new',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      minValue: null,
      maxValue: 10,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    } as AlertThreshold);

  updateThreshold = (): Observable<AlertThreshold> => of({} as AlertThreshold);
  deleteThreshold = (): Observable<void> => of(undefined);
  evaluateThresholds = (): Observable<Alert[]> => of([]);
  resolveAlert = (): Observable<Alert> => of({} as Alert);
  notifyAlert = (): Observable<Alert> => of({} as Alert);
}

describe('AlertsPageComponent', () => {
  let component: AlertsPageComponent;
  let fixture: ComponentFixture<AlertsPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertsPageComponent],
      providers: [
        { provide: AlertsService, useClass: AlertsServiceStub },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        {
          provide: AdminCourseCatalogService,
          useValue: {
            names: signal(new Map<string, string>()),
            entries: signal([]),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('course names', () => {
    const course = 'CURS-9';
    const aThresholdOf = (courseId: string): AlertThreshold => ({
      id: 'th-9',
      indicator: 'INACTIVITY_DAYS',
      courseId,
      minValue: null,
      maxValue: 10,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    });

    it('asks for the name of the course of every threshold', () => {
      const stub = TestBed.inject(AlertsService) as unknown as AlertsServiceStub;
      stub.thresholdsSignal.set([aThresholdOf(course)]);
      fixture.detectChanges();

      const request = TestBed.inject(HttpTestingController).expectOne(
        `/api/course/course-cohorts/${course}`,
      );
      expect(request.request.method).toBe('GET');
      request.flush({ courseBaseName: 'Programación IV' });
    });

    it('shows the course of a threshold by its name, never by its identifier', () => {
      const stub = TestBed.inject(AlertsService) as unknown as AlertsServiceStub;
      stub.thresholdsSignal.set([aThresholdOf(course)]);
      fixture.detectChanges();
      TestBed.inject(HttpTestingController)
        .expectOne(`/api/course/course-cohorts/${course}`)
        .flush({ courseBaseName: 'Programación IV' });
      fixture.detectChanges();

      const table = (fixture.nativeElement as HTMLElement).querySelector(
        'app-alert-threshold-table',
      );
      expect(table?.textContent).toContain('Programación IV');
      expect(table?.textContent).not.toContain(course);
    });
  });

  it('names the second tab after what it lists, every alert, not only the active ones', () => {
    expect(component.tabs().map(tab => tab.label)).toEqual(['Umbrales configurados', 'Alertas']);
    expect(component.tabs()[1].count).toBe(1);
  });

  it('renders threshold table by default', () => {
    expect(component.activeTab()).toBe('thresholds');
    const table = (fixture.nativeElement as HTMLElement).querySelector('app-alert-threshold-table');
    expect(table).toBeTruthy();
  });

  it('switches to alerts tab when tab is clicked', () => {
    component.activeTab.set('alerts');
    fixture.detectChanges();

    const list = (fixture.nativeElement as HTMLElement).querySelector('app-active-alerts-list');
    expect(list).toBeTruthy();
  });

  it('calculates active alerts count correctly', () => {
    expect(component.activeAlertsCount()).toBe(1);
  });

  it('opens and closes create modal', () => {
    component.openCreateModal();
    expect(component.isModalOpen()).toBe(true);
    expect(component.selectedThreshold()).toBeNull();

    component.closeModal();
    expect(component.isModalOpen()).toBe(false);
  });

  it('saves threshold and displays success feedback', () => {
    component.saveThreshold({
      indicator: 'INACTIVITY_DAYS',
      maxValue: 10,
    });

    expect(component.feedbackSuccess()).toBe('Umbral creado correctamente.');
  });

  it('triggers evaluation on header button click', () => {
    const root = fixture.nativeElement as HTMLElement;
    const evalBtn = root.querySelectorAll(
      '.header-actions generic-button button',
    )[0] as HTMLButtonElement;
    evalBtn.click();
    fixture.detectChanges();

    expect(component.feedbackSuccess()).toBe('Evaluación de umbrales ejecutada con éxito.');
  });

  it('triggerEvaluation_whenNoThresholdsExist_disablesButtonWithTooltip', () => {
    const stub = TestBed.inject(AlertsService) as unknown as AlertsServiceStub;
    stub.thresholdsSignal.set([]);
    fixture.detectChanges();

    expect(component.hasEnabledThresholds()).toBe(false);
    expect(component.isEvaluationDisabled()).toBe(true);
    expect(component.evaluationButtonTitle()).toBe('No hay umbrales habilitados para evaluar.');

    const evalBtn = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.header-actions generic-button button',
    )[0] as HTMLButtonElement;
    expect(evalBtn.disabled).toBe(true);
  });

  it('triggerEvaluation_whenAllThresholdsDisabled_disablesButtonWithTooltip', () => {
    const stub = TestBed.inject(AlertsService) as unknown as AlertsServiceStub;
    stub.thresholdsSignal.set([
      {
        id: 'th-1',
        indicator: 'FAILURE_RATE',
        courseId: null,
        minValue: 0,
        maxValue: 30,
        enabled: false,
        createdAt: '2026-10-07T12:00:00Z',
        updatedAt: null,
      },
    ]);
    fixture.detectChanges();

    expect(component.hasEnabledThresholds()).toBe(false);
    expect(component.isEvaluationDisabled()).toBe(true);
    expect(component.evaluationButtonTitle()).toBe('No hay umbrales habilitados para evaluar.');

    const evalBtn = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.header-actions generic-button button',
    )[0] as HTMLButtonElement;
    expect(evalBtn.disabled).toBe(true);
  });

  it('opens delete confirmation modal and executes delete', () => {
    const threshold: AlertThreshold = {
      id: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      minValue: 0,
      maxValue: 30,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    };

    component.requestDeleteThreshold(threshold);
    expect(component.isDeleteModalOpen()).toBe(true);

    component.confirmDeleteThreshold();
    expect(component.feedbackSuccess()).toBe('Umbral eliminado correctamente.');
    expect(component.isDeleteModalOpen()).toBe(false);
  });

  it('resolves active alert and displays success feedback', () => {
    const alert: Alert = {
      id: 'al-1',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      currentValue: 45,
      status: 'ACTIVE',
      triggeredAt: '2026-10-07T12:00:00Z',
      resolvedAt: null,
      details: null,
    };

    component.resolveAlert(alert);
    expect(component.feedbackSuccess()).toBe('La alerta ha sido marcada como resuelta.');
  });

  it('saveThreshold_duplicateConflict409_displaysConflictErrorMessageAndKeepsPanelOpen', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    vi.spyOn(service, 'createThreshold').mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { status: 409, error: 'Conflict', message: 'Duplicate threshold' },
          }),
      ),
    );

    // WHEN
    component.openCreateModal();
    component.saveThreshold({
      indicator: 'FAILURE_RATE',
      minValue: 0,
      maxValue: 10,
    });

    // THEN
    expect(component.feedbackError()).toBe(
      'Ya existe un umbral configurado para ese indicador y curso.',
    );
    expect(component.isMutating()).toBe(false);
    expect(component.isModalOpen()).toBe(true);
  });

  it('saveThreshold_genericError_displaysGenericErrorMessageAndKeepsPanelOpen', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    vi.spyOn(service, 'createThreshold').mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: 'Server error' })),
    );

    // WHEN
    component.openCreateModal();
    component.saveThreshold({
      indicator: 'FAILURE_RATE',
      minValue: 0,
      maxValue: 10,
    });

    // THEN
    expect(component.feedbackError()).toBe('Ocurrió un error al guardar el umbral de alerta.');
    expect(component.isMutating()).toBe(false);
    expect(component.isModalOpen()).toBe(true);
  });

  it('openCreateModal_rendersCreationSidePanelWithProperLabelWithoutRedundantLandmark', () => {
    // GIVEN
    expect(component.isModalOpen()).toBe(false);

    // WHEN
    component.openCreateModal();
    fixture.detectChanges();

    // THEN
    expect(component.isModalOpen()).toBe(true);
    expect(component.selectedThreshold()).toBeNull();
    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside.side-panel-area');
    expect(aside).toBeTruthy();
    expect(aside?.getAttribute('aria-label')).toBeNull();
    const sidePanel = (fixture.nativeElement as HTMLElement).querySelector('app-side-panel');
    expect(sidePanel?.getAttribute('aria-label')).toBe('Nuevo umbral de alerta');
  });

  it('opens notification modal when openNotifyModal is called', () => {
    // GIVEN
    const targetAlert: Alert = {
      id: 'al-test',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-1',
      currentValue: 50,
      status: 'ACTIVE',
      triggeredAt: '2026-10-15T12:00:00Z',
      resolvedAt: null,
      details: null,
    };

    // WHEN
    component.openNotifyModal(targetAlert);

    // THEN
    expect(component.isNotifyModalOpen()).toBe(true);
    expect(component.alertToNotify()).toEqual(targetAlert);
  });

  it('closes notification modal and clears selected alert on closeNotifyModal', () => {
    // GIVEN
    component.isNotifyModalOpen.set(true);
    component.alertToNotify.set({ id: 'al-test' } as Alert);

    // WHEN
    component.closeNotifyModal();

    // THEN
    expect(component.isNotifyModalOpen()).toBe(false);
    expect(component.alertToNotify()).toBeNull();
  });

  it('confirms notification successfully, closes modal and shows success message', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    const spy = vi.spyOn(service, 'notifyAlert').mockReturnValue(
      of({
        id: 'al-test',
        notifiedAt: '2026-10-17T15:00:00Z',
      } as Alert),
    );
    const targetAlert: Alert = {
      id: 'al-test',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-1',
      currentValue: 50,
      status: 'ACTIVE',
      triggeredAt: '2026-10-15T12:00:00Z',
      resolvedAt: null,
      details: null,
    };
    component.openNotifyModal(targetAlert);

    // WHEN
    component.confirmNotification({ studentIds: ['stu-1'], reason: 'Recordatorio' });

    // THEN
    expect(spy).toHaveBeenCalledWith('al-test', { studentIds: ['stu-1'], reason: 'Recordatorio' });
    expect(component.isNotifying()).toBe(false);
    expect(component.isNotifyModalOpen()).toBe(false);
    expect(component.feedbackSuccess()).toBe('Notificación enviada a los alumnos afectados.');
  });

  it('handles notification failure, shows error feedback and keeps modal accessible', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    vi.spyOn(service, 'notifyAlert').mockReturnValue(throwError(() => new Error('Server error')));
    const targetAlert: Alert = {
      id: 'al-test',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-1',
      currentValue: 50,
      status: 'ACTIVE',
      triggeredAt: '2026-10-15T12:00:00Z',
      resolvedAt: null,
      details: null,
    };
    component.openNotifyModal(targetAlert);

    // WHEN
    component.confirmNotification({ reason: 'Aviso urgente' });

    // THEN
    expect(component.isNotifying()).toBe(false);
    expect(component.feedbackError()).toBe(
      'Error al enviar la notificación a los alumnos afectados.',
    );
  });
});
