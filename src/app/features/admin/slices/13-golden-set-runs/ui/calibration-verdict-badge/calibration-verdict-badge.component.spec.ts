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
});
