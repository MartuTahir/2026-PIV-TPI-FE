import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it } from 'vitest';

import {
  CalibrationRunSummary,
  CalibrationTolerance,
  toVerdictView,
} from '../../data-access/calibration-verdict.models';
import { CalibrationAlertBannerComponent } from './calibration-alert-banner.component';

const TOLERANCE: CalibrationTolerance = { average: 5, dimension: 10 };

const FAILED_RUN: CalibrationRunSummary = {
  runId: 'run-2',
  state: 'FAILED',
  maeFinal: 6.2,
  maxIndividualError: 12,
  finishedAt: '2026-10-04T18:00:00Z',
};

describe('CalibrationAlertBannerComponent (#284)', () => {
  let fixture: ComponentFixture<CalibrationAlertBannerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalibrationAlertBannerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CalibrationAlertBannerComponent);
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function show(run: CalibrationRunSummary | null): void {
    fixture.componentRef.setInput('view', toVerdictView(run, TOLERANCE));
    fixture.detectChanges();
  }

  it('raises an alert with every crossed limit while the evaluator is out of tolerance', () => {
    show(FAILED_RUN);

    const alert = host().querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Evaluador fuera de tolerancia');
    expect(alert?.textContent).toContain('Error promedio: 6,2 puntos (máximo 5 puntos).');
    expect(alert?.textContent).toContain('Peor caso: 12 puntos (máximo 10 puntos).');
  });

  it('never says the model was switched: the admin does it', () => {
    show(FAILED_RUN);

    expect(host().textContent).toContain('El modelo sigue activo');
    expect(host().textContent).not.toMatch(/se conmut[oó] autom[aá]ticamente/i);
  });

  it('emits when the admin asks to review the reserve models', () => {
    show(FAILED_RUN);
    let asked = 0;
    fixture.componentInstance.reviewReserves.subscribe(() => asked++);

    const button = Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => (candidate.textContent ?? '').includes('Ver modelos de reserva'),
    );
    if (!button) {
      throw new Error('No "Ver modelos de reserva" button');
    }
    button.click();

    expect(asked).toBe(1);
  });

  it.each<[string, CalibrationRunSummary | null]>([
    ['within tolerance', { ...FAILED_RUN, state: 'PASSED', maeFinal: 3, maxIndividualError: 6 }],
    ['calibrating', { ...FAILED_RUN, state: 'RUNNING', maeFinal: null, maxIndividualError: null }],
    ['never calibrated', null],
  ])('stays hidden while the evaluator is %s', (_case, run) => {
    show(run);

    expect(host().querySelector('generic-callout')).toBeNull();
  });
});
