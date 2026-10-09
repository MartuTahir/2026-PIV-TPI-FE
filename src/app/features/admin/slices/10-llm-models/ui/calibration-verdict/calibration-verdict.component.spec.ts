import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CalibrationTolerance, toVerdictView } from '../../data-access/calibration-verdict.models';
import { CalibrationVerdictComponent } from './calibration-verdict.component';

const TOLERANCE: CalibrationTolerance = { average: 5, dimension: 10 };

describe('CalibrationVerdictComponent (#284)', () => {
  let fixture: ComponentFixture<CalibrationVerdictComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalibrationVerdictComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CalibrationVerdictComponent);
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the verdict, what it means and each error next to its PAR-14 limit', () => {
    fixture.componentRef.setInput(
      'view',
      toVerdictView(
        {
          runId: 'run-1',
          state: 'PASSED',
          maeFinal: 4.2,
          maxIndividualError: 8,
          finishedAt: '2026-10-04T18:00:00Z',
        },
        TOLERANCE,
      ),
    );
    fixture.detectChanges();

    expect(host().querySelector('generic-badge')?.textContent).toContain('Dentro de tolerancia');
    expect(host().textContent).toContain('cumple PAR-14');
    const measures = Array.from(host().querySelectorAll('.measure')).map(
      measure => measure.textContent ?? '',
    );
    expect(measures[0]).toContain('Error promedio');
    expect(measures[0]).toContain('4,2 puntos');
    expect(measures[0]).toContain('máximo 5 puntos');
    expect(host().textContent).not.toContain('supera el límite');
  });

  it('says in words which limit was crossed, not only with the color', () => {
    fixture.componentRef.setInput(
      'view',
      toVerdictView(
        {
          runId: 'run-2',
          state: 'FAILED',
          maeFinal: 6.2,
          maxIndividualError: 9,
          finishedAt: '2026-10-04T18:00:00Z',
        },
        TOLERANCE,
      ),
    );
    fixture.detectChanges();

    const exceeded = host().querySelectorAll('.measure.exceeded');
    expect(exceeded.length).toBe(1);
    expect(exceeded[0].textContent).toContain('Error promedio');
    expect(exceeded[0].textContent).toContain('supera el límite');
  });

  it('shows no measures for an evaluator that was never calibrated', () => {
    fixture.componentRef.setInput('view', toVerdictView(null, TOLERANCE));
    fixture.detectChanges();

    expect(host().querySelector('generic-badge')?.textContent).toContain('Sin calibrar');
    expect(host().querySelector('dl')).toBeNull();
  });
});
