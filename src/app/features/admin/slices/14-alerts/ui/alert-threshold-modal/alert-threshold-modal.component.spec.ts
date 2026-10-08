import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AlertThreshold } from '../../data-access/alerts.models';
import { AlertThresholdModalComponent } from './alert-threshold-modal.component';

describe('AlertThresholdModalComponent', () => {
  let component: AlertThresholdModalComponent;
  let fixture: ComponentFixture<AlertThresholdModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertThresholdModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertThresholdModalComponent);
    component = fixture.componentInstance;
  });

  it('validates min value cannot be greater than max value', () => {
    component.minValue.set(50);
    component.maxValue.set(20);
    expect(component.validationError()).toBe(
      'El valor mínimo no puede ser mayor que el valor máximo.',
    );
  });

  it('validates at least one limit is required', () => {
    component.minValue.set(null);
    component.maxValue.set(null);
    expect(component.validationError()).toBe(
      'Debés especificar al menos un límite (mínimo o máximo).',
    );
  });

  it('emits save with correct payload when valid', () => {
    let emittedPayload: unknown;
    component.save.subscribe(p => {
      emittedPayload = p;
    });

    component.indicator.set('FAILURE_RATE');
    component.courseId.set('CURS-2W2');
    component.minValue.set(0);
    component.maxValue.set(30);
    component.enabled.set(true);

    component.onSave();

    expect(emittedPayload).toEqual({
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-2W2',
      minValue: 0,
      maxValue: 30,
      enabled: true,
    });
  });

  it('prefills fields when editing existing threshold', () => {
    const existing: AlertThreshold = {
      id: 'th-1',
      indicator: 'INACTIVITY_DAYS',
      courseId: 'CURS-1',
      minValue: 1,
      maxValue: 10,
      enabled: false,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', existing);
    fixture.detectChanges();

    expect(component.indicator()).toBe('INACTIVITY_DAYS');
    expect(component.courseId()).toBe('CURS-1');
    expect(component.minValue()).toBe(1);
    expect(component.maxValue()).toBe(10);
    expect(component.enabled()).toBe(false);
  });

  it('resets form when opened for creation', () => {
    component.indicator.set('INACTIVITY_DAYS');
    component.courseId.set('CURS-OLD');
    component.minValue.set(5);

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', null);
    fixture.detectChanges();

    expect(component.indicator()).toBe('FAILURE_RATE');
    expect(component.courseId()).toBe('');
    expect(component.minValue()).toBeNull();
  });
});
