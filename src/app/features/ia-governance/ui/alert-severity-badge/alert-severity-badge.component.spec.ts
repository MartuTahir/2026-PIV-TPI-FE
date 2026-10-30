import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { AlertSeverityBadgeComponent } from './alert-severity-badge.component';

describe('AlertSeverityBadgeComponent', () => {
  let fixture: ComponentFixture<AlertSeverityBadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertSeverityBadgeComponent],
      providers: [provideSpanishI18n()],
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

describe('AlertSeverityBadgeComponent in English', () => {
  it('writes the label and its accessible name in English', async () => {
    await TestBed.configureTestingModule({
      imports: [AlertSeverityBadgeComponent],
      providers: [provideEnglishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(AlertSeverityBadgeComponent);
    fixture.componentRef.setInput('severity', 'CRITICA');
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Critical');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('generic-badge')
        ?.getAttribute('aria-label'),
    ).toBe('Severity: Critical');
  });
});
