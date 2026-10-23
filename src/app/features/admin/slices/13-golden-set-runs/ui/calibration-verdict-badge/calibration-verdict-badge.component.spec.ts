import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CalibrationVerdictBadgeComponent } from './calibration-verdict-badge.component';

describe('CalibrationVerdictBadgeComponent', () => {
  let fixture: ComponentFixture<CalibrationVerdictBadgeComponent>;
  let component: CalibrationVerdictBadgeComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalibrationVerdictBadgeComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CalibrationVerdictBadgeComponent);
    component = fixture.componentInstance;
    // `verdict` is a required input: detectChanges() must wait until a test sets it.
  });

  function render(verdict: string): string {
    fixture.componentRef.setInput('verdict', verdict);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';
  }

  const cases: readonly [string, string, string][] = [
    ['APPROVED', 'success', 'Aprobado'],
    ['PASSED', 'success', 'Aprobado'],
    ['DISAPPROVE', 'danger', 'Desaprobado'],
    ['FAILED', 'danger', 'Desaprobado'],
    ['ERROR', 'danger', 'Con error'],
    ['PENDING', 'gold', 'En proceso'],
    ['RUNNING', 'gold', 'En proceso'],
    ['QUEUED', 'gold', 'En cola'],
    ['CANCELLED', 'neutral', 'Cancelada'],
    ['EXPIRED', 'neutral', 'Vencida'],
  ];

  for (const [verdict, tone, label] of cases) {
    it(`renders ${verdict} as "${label}" with the ${tone} tone`, () => {
      // GIVEN / WHEN
      const text = render(verdict);

      // THEN
      expect(component.tone()).toBe(tone);
      expect(text).toBe(label);
    });
  }

  it('falls back to the raw value with a neutral tone for an unknown verdict', () => {
    // GIVEN / WHEN
    const text = render('SOMETHING_ELSE');

    // THEN
    expect(component.tone()).toBe('neutral');
    expect(component.label()).toBe('SOMETHING_ELSE');
    expect(text).toBe('SOMETHING_ELSE');
  });

  it('does not read a property of the prototype as a known verdict', () => {
    // GIVEN / WHEN
    const text = render('toString');

    // THEN
    expect(component.tone()).toBe('neutral');
    expect(text).toBe('toString');
  });
});
