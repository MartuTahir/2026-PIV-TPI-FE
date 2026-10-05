import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CalibrationVerdictBadgeComponent } from './calibration-verdict-badge.component';

describe('CalibrationVerdictBadgeComponent', () => {
  let fixture: ComponentFixture<CalibrationVerdictBadgeComponent>;
  let component: CalibrationVerdictBadgeComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalibrationVerdictBadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CalibrationVerdictBadgeComponent);
    component = fixture.componentInstance;
    // `verdict` is a required input: detectChanges() must wait until a test sets it.
  });

  it('maps APPROVED to the green tone', () => {
    fixture.componentRef.setInput('verdict', 'APPROVED');
    fixture.detectChanges();

    expect(component.tone()).toBe('green');
    expect(component.label()).toBe('Aprobado');
  });

  it('maps DISAPPROVE to the red tone', () => {
    fixture.componentRef.setInput('verdict', 'DISAPPROVE');
    fixture.detectChanges();

    expect(component.tone()).toBe('red');
    expect(component.label()).toBe('Desaprobado');
  });

  it('maps PENDING to the gold tone', () => {
    fixture.componentRef.setInput('verdict', 'PENDING');
    fixture.detectChanges();

    expect(component.tone()).toBe('gold');
    expect(component.label()).toBe('En proceso');
  });

  it('maps the T07 PASSED verdict to the green tone', () => {
    fixture.componentRef.setInput('verdict', 'PASSED');
    fixture.detectChanges();

    expect(component.tone()).toBe('green');
    expect(component.label()).toBe('Aprobado');
  });

  it('maps the T07 FAILED verdict to the red tone', () => {
    fixture.componentRef.setInput('verdict', 'FAILED');
    fixture.detectChanges();

    expect(component.tone()).toBe('red');
    expect(component.label()).toBe('Desaprobado');
  });

  it('falls back to the raw value with a neutral tone for an unknown verdict', () => {
    fixture.componentRef.setInput('verdict', 'SOMETHING_ELSE');
    fixture.detectChanges();

    expect(component.tone()).toBe('neutral');
    expect(component.label()).toBe('SOMETHING_ELSE');
  });
});
