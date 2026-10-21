import { ComponentFixture, TestBed } from '@angular/core/testing';

import { textOf } from '../../../../testing/dom.testing';
import { AlertSeverityBadgeComponent } from './alert-severity-badge.component';

describe('AlertSeverityBadgeComponent', () => {
  let fixture: ComponentFixture<AlertSeverityBadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertSeverityBadgeComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AlertSeverityBadgeComponent);
  });

  it('renders a critical alert with the danger tone', () => {
    fixture.componentRef.setInput('severity', 'CRITICA');
    fixture.detectChanges();

    expect(fixture.componentInstance.tone()).toBe('danger');
    expect(textOf(fixture)).toContain('Crítica');
  });

  it('renders a preventive alert in gold', () => {
    fixture.componentRef.setInput('severity', 'ADVERTENCIA');
    fixture.detectChanges();

    expect(fixture.componentInstance.tone()).toBe('gold');
    expect(textOf(fixture)).toContain('Advertencia');
  });
});
