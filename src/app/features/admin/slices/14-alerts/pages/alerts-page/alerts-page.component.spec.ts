import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Alert, AlertThreshold } from '../../data-access/alerts.models';
import { AlertsService } from '../../data-access/alerts.service';
import { AlertsPageComponent } from './alerts-page.component';

class AlertsServiceStub {
  readonly thresholdsResource = () =>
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

  readonly alertsResource = () =>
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

  createThreshold = () =>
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

  updateThreshold = () => of({} as AlertThreshold);
  deleteThreshold = () => of(undefined);
  evaluateThresholds = () => of([]);
  resolveAlert = () => of({} as Alert);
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
});
