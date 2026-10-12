import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericProgress, GenericStatusIcon } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { CeilingUsageComponent } from './ceiling-usage.component';

describe('CeilingUsageComponent', () => {
  let fixture: ComponentFixture<CeilingUsageComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CeilingUsageComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CeilingUsageComponent);
  });

  function render(usedPct: string, costUsd = '16.7500', ceilingUsd = '50.0000'): void {
    fixture.componentRef.setInput('usedPct', usedPct);
    fixture.componentRef.setInput('costUsd', costUsd);
    fixture.componentRef.setInput('ceilingUsd', ceilingUsd);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const progress = (): GenericProgress =>
    fixture.debugElement.query(By.directive(GenericProgress)).componentInstance as GenericProgress;
  const statusIcon = (): GenericStatusIcon =>
    fixture.debugElement.query(By.directive(GenericStatusIcon))
      .componentInstance as GenericStatusIcon;
  const levelText = (): string => element().querySelector('.level')?.textContent ?? '';

  it('fills the bar with the usage the service reports', () => {
    // GIVEN a month that used a quarter of its ceiling
    // WHEN the component renders
    render('25.50');

    // THEN
    expect(progress().value()).toBe(25.5);
    expect(progress().max()).toBe(100);
  });

  const LEVELS: readonly (readonly [string, string, string, string])[] = [
    ['0.00', 'success', 'success', 'Uso normal'],
    ['69.99', 'success', 'success', 'Uso normal'],
    ['70.00', 'gold', 'warning', 'Atención'],
    ['89.99', 'gold', 'warning', 'Atención'],
    ['90.00', 'danger', 'danger', 'Crítico'],
    ['100.00', 'danger', 'danger', 'Crítico'],
  ];

  for (const [usedPct, barTone, iconTone, text] of LEVELS) {
    it(`shows ${usedPct} % as "${text}": the bar, the icon and the words agree`, () => {
      // GIVEN usage at the edge of a level
      // WHEN
      render(usedPct);

      // THEN the level is told by a word and an icon, never by the color of the bar alone
      expect(progress().tone()).toBe(barTone);
      expect(statusIcon().tone()).toBe(iconTone);
      expect(levelText()).toContain(text);
    });
  }

  it('writes the percentage in the language of the user', () => {
    // GIVEN
    // WHEN
    render('25.50');

    // THEN
    expect(element().textContent).toContain('25,5 %');
    expect(element().textContent).toContain('del techo');
  });

  it('writes the amounts exactly as the service sends them', () => {
    // GIVEN a cost and a ceiling with their four decimals
    // WHEN
    render('33.50', '16.7500', '50.0000');

    // THEN
    expect(element().textContent).toContain('US$ 16,75 de US$ 50,00');
  });

  it('never overflows the bar when the ceiling is exceeded, and still says how much was used', () => {
    // GIVEN a month 35 % over its ceiling
    // WHEN
    render('135.40', '67.7000', '50.0000');

    // THEN
    expect(progress().value()).toBe(100);
    expect(element().textContent).toContain('135,4 %');
    expect(levelText()).toContain('Crítico');
  });

  it('says there is no data when the service sends no percentage', () => {
    // GIVEN a percentage that cannot be read
    // WHEN
    render('');

    // THEN
    expect(progress().value()).toBe(0);
    expect(progress().tone()).toBe('primary');
    expect(levelText()).toContain('Sin dato del techo');
    expect(element().textContent).toContain('—');
  });

  it('names the bar by the amounts it measures, not by a repeat of the heading', () => {
    // GIVEN a month with a cost and a ceiling
    // WHEN
    render('25.50', '12.7500', '50.0000');

    // THEN the heading says what the block is, the bar says what it measures
    expect(element().querySelector('generic-title')?.textContent).toContain(
      'Uso del techo mensual',
    );
    expect(progress().label()).toBe('US$ 12,75 de US$ 50,00');
    expect(element().querySelectorAll('.detail').length).toBe(0);
  });

  it('hides the decorative icon from screen readers, the words already carry the level', () => {
    // GIVEN
    // WHEN
    render('25.50');

    // THEN
    expect(element().querySelector('[aria-hidden="true"] generic-status-icon')).not.toBeNull();
  });
});
