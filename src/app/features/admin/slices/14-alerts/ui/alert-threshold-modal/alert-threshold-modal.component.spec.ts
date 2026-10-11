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

  it('validate_minGreaterThanMax_returnsError', () => {
    // GIVEN
    component.minValue.set(50);
    component.maxValue.set(20);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El valor mínimo no puede ser mayor que el valor máximo.');
  });

  it('validate_bothBoundariesNull_returnsError', () => {
    // GIVEN
    component.minValue.set(null);
    component.maxValue.set(null);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('Debés especificar al menos un límite (mínimo o máximo).');
  });

  it('validate_negativeMinValue_returnsError', () => {
    // GIVEN
    component.minValue.set(-5);
    component.maxValue.set(20);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El valor mínimo no puede ser negativo.');
    expect(component.minError()).toBe('El valor mínimo no puede ser negativo.');
  });

  it('validate_negativeMaxValue_returnsError', () => {
    // GIVEN
    component.minValue.set(0);
    component.maxValue.set(-1);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El valor máximo no puede ser negativo.');
    expect(component.maxError()).toBe('El valor máximo no puede ser negativo.');
  });

  it('validate_percentageExceeding100_returnsError', () => {
    // GIVEN
    component.indicator.set('FAILURE_RATE');
    component.minValue.set(10);
    component.maxValue.set(120);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El porcentaje máximo no puede superar el 100%.');
    expect(component.maxError()).toBe('El porcentaje máximo no puede superar el 100%.');
  });

  it('validate_inactivityDaysExceeding100_isAccepted', () => {
    // GIVEN
    component.indicator.set('INACTIVITY_DAYS');
    component.minValue.set(0);
    component.maxValue.set(180);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBeNull();
  });

  it('validate_nonNumericInput_returnsError', () => {
    // GIVEN
    component.onMinChange('abc');

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('Ingresá un número válido.');
    expect(component.minError()).toBe('Ingresá un número válido.');
  });

  it('validate_courseIdReservedAll_returnsError', () => {
    // GIVEN
    component.courseId.set('all');
    component.minValue.set(10);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El ID de curso no puede ser "ALL" (palabra reservada).');
    expect(component.courseIdError()).toBe(
      'El ID de curso no puede ser "ALL" (palabra reservada).',
    );
  });

  it('validate_courseIdExceeds64Characters_returnsError', () => {
    // GIVEN
    component.courseId.set('C'.repeat(65));
    component.minValue.set(10);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('El ID de curso no puede superar los 64 caracteres.');
    expect(component.courseIdError()).toBe('El ID de curso no puede superar los 64 caracteres.');
  });

  it('validate_duplicateGlobalThresholdInCreateMode_returnsError', () => {
    // GIVEN
    const existing: AlertThreshold[] = [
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
    ];
    fixture.componentRef.setInput('existingThresholds', existing);
    fixture.componentRef.setInput('initialThreshold', null);
    component.indicator.set('FAILURE_RATE');
    component.courseId.set('');
    component.minValue.set(5);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe('Ya existe un umbral global para el indicador "Tasa de reprobación".');
    expect(component.duplicateError()).toBe(
      'Ya existe un umbral global para el indicador "Tasa de reprobación".',
    );
  });

  it('validate_duplicateCourseThresholdInCreateMode_returnsError', () => {
    // GIVEN
    const existing: AlertThreshold[] = [
      {
        id: 'th-1',
        indicator: 'INACTIVITY_DAYS',
        courseId: 'CURS-1',
        minValue: 0,
        maxValue: 14,
        enabled: true,
        createdAt: '2026-10-07T12:00:00Z',
        updatedAt: null,
      },
    ];
    fixture.componentRef.setInput('existingThresholds', existing);
    fixture.componentRef.setInput('initialThreshold', null);
    component.indicator.set('INACTIVITY_DAYS');
    component.courseId.set('CURS-1');
    component.minValue.set(7);

    // WHEN
    const error = component.validationError();

    // THEN
    expect(error).toBe(
      'Ya existe un umbral para el indicador "Días de inactividad" en el curso "CURS-1".',
    );
  });

  it('validate_sameThresholdInEditMode_isAccepted', () => {
    // GIVEN
    const existing: AlertThreshold = {
      id: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      minValue: 0,
      maxValue: 30,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    };
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', existing);
    fixture.componentRef.setInput('existingThresholds', [existing]);
    fixture.detectChanges();

    // WHEN
    const duplicate = component.duplicateError();

    // THEN
    expect(duplicate).toBe('');
    expect(component.validationError()).toBeNull();
  });

  it('onSave_validForm_emitsPayload', () => {
    // GIVEN
    let emittedPayload: unknown;
    component.save.subscribe(p => {
      emittedPayload = p;
    });

    component.indicator.set('FAILURE_RATE');
    component.courseId.set('CURS-2W2');
    component.minValue.set(0);
    component.maxValue.set(30);
    component.enabled.set(true);

    // WHEN
    component.onSave();

    // THEN
    expect(emittedPayload).toEqual({
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-2W2',
      minValue: 0,
      maxValue: 30,
      enabled: true,
    });
  });

  it('initialThreshold_existingThresholdProvided_prefillsFields', () => {
    // GIVEN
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

    // WHEN
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', existing);
    fixture.detectChanges();

    // THEN
    expect(component.indicator()).toBe('INACTIVITY_DAYS');
    expect(component.courseId()).toBe('CURS-1');
    expect(component.minValue()).toBe(1);
    expect(component.maxValue()).toBe(10);
    expect(component.enabled()).toBe(false);
  });

  it('initialThreshold_nullProvided_resetsForm', () => {
    // GIVEN
    component.indicator.set('INACTIVITY_DAYS');
    component.courseId.set('CURS-OLD');
    component.minValue.set(5);

    // WHEN
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', null);
    fixture.detectChanges();

    // THEN
    expect(component.indicator()).toBe('FAILURE_RATE');
    expect(component.courseId()).toBe('');
    expect(component.minValue()).toBeNull();
  });

  it('render_creationMode_rendersCreateButtonLabel', () => {
    // GIVEN
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', null);
    fixture.detectChanges();

    // WHEN
    const submitBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );

    // THEN
    expect(submitBtn?.textContent?.trim()).toBe('Crear umbral');
  });

  it('render_editMode_rendersSaveButtonLabel', () => {
    // GIVEN
    const existing: AlertThreshold = {
      id: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      minValue: 0,
      maxValue: 30,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    };
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('initialThreshold', existing);
    fixture.detectChanges();

    // WHEN
    const submitBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );

    // THEN
    expect(submitBtn?.textContent?.trim()).toBe('Guardar');
  });
});
