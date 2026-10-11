import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { Alert, AlertThreshold } from '../../data-access/alerts.models';
import { AlertsService } from '../../data-access/alerts.service';
import { AlertsPageComponent } from './alerts-page.component';

class AlertsServiceStub {
  readonly thresholdsResource = (): HttpResourceRef<AlertThreshold[] | undefined> =>
    ({
      value: signal<AlertThreshold[]>([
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
      ]),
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
}

describe('AlertsPageComponent', () => {
  let component: AlertsPageComponent;
  let fixture: ComponentFixture<AlertsPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertsPageComponent],
      providers: [{ provide: AlertsService, useClass: AlertsServiceStub }],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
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

  it('saveThreshold_duplicateConflict409_displaysConflictErrorMessage', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    vi.spyOn(service, 'createThreshold').mockReturnValue(throwError(() => ({ status: 409 })));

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
  });

  it('saveThreshold_genericError_displaysGenericErrorMessage', () => {
    // GIVEN
    const service = TestBed.inject(AlertsService);
    vi.spyOn(service, 'createThreshold').mockReturnValue(throwError(() => ({ status: 500 })));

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
  });

  it('openCreateModal_rendersCreationSidePanelWithProperLabel', () => {
    // GIVEN
    expect(component.isModalOpen()).toBe(false);

    // WHEN
    component.openCreateModal();
    fixture.detectChanges();

    // THEN
    expect(component.isModalOpen()).toBe(true);
    expect(component.selectedThreshold()).toBeNull();
    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside.side-panel-area');
    expect(aside?.getAttribute('aria-label')).toBe('Nuevo umbral');
  });
});
