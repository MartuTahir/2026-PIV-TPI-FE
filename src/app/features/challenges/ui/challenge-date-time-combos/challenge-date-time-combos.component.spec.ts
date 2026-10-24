import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CHALLENGE_CLOCK, ChallengeDateComboComponent } from './challenge-date-combo.component';
import { ChallengeTimeComboComponent } from './challenge-time-combo.component';

const rootOf = (
  fixture:
    ComponentFixture<ChallengeDateComboComponent> | ComponentFixture<ChallengeTimeComboComponent>,
): HTMLElement => fixture.nativeElement as HTMLElement;

describe('challenge date and time combos', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeDateComboComponent, ChallengeTimeComboComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CHALLENGE_CLOCK, useValue: (): Date => new Date(2026, 9, 22) },
      ],
    }).compileComponents();
  });

  it('parses a typed date into the ISO model value', () => {
    const fixture = TestBed.createComponent(ChallengeDateComboComponent);
    fixture.componentRef.setInput('ariaLabel', 'Fecha de apertura');
    fixture.componentRef.setInput('min', '2026-10-01');
    fixture.detectChanges();

    const input = rootOf(fixture).querySelector<HTMLInputElement>('.dc-in')!;
    input.value = '27/10/2026';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('2026-10-27');
    expect(input.value).toBe('27/10/2026');
  });

  it('selects a date from the calendar and clamps keyboard movement at min', () => {
    const fixture = TestBed.createComponent(ChallengeDateComboComponent);
    fixture.componentRef.setInput('ariaLabel', 'Fecha límite');
    fixture.componentRef.setInput('min', '2026-10-25');
    fixture.componentInstance.value.set('2026-10-25');
    fixture.detectChanges();

    const calendarButton = rootOf(fixture).querySelector<HTMLButtonElement>('.dc-btn')!;
    calendarButton.click();
    fixture.detectChanges();
    const calendar = rootOf(fixture).querySelector<HTMLElement>('.cal')!;
    calendar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(rootOf(fixture).querySelector('[data-d="2026-10-25"]')?.getAttribute('tabindex')).toBe(
      '0',
    );
    expect(rootOf(fixture).querySelector('[data-d="2026-10-24"]')?.hasAttribute('disabled')).toBe(
      true,
    );

    const selectable = rootOf(fixture).querySelector<HTMLButtonElement>('[data-d="2026-10-26"]')!;
    selectable.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('2026-10-26');
    expect(rootOf(fixture).querySelector('.cal')?.hasAttribute('hidden')).toBe(true);
  });

  it.each([
    ['9', '09:00'],
    ['9.30', '09:30'],
    ['930', '09:30'],
    ['9:5', '09:05'],
  ])('normalizes typed time %s to %s', (typed, normalized) => {
    const fixture = TestBed.createComponent(ChallengeTimeComboComponent);
    fixture.componentRef.setInput('ariaLabel', 'Hora de apertura');
    fixture.componentRef.setInput('idBase', 'opens-at');
    fixture.detectChanges();

    const input = rootOf(fixture).querySelector<HTMLInputElement>('input')!;
    input.value = typed;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe(normalized);
    expect(input.value).toBe(normalized);
    expect(input.classList.contains('invalid')).toBe(false);
  });

  it('marks an invalid time and allows listbox selection', () => {
    const fixture = TestBed.createComponent(ChallengeTimeComboComponent);
    fixture.componentRef.setInput('ariaLabel', 'Hora límite');
    fixture.componentRef.setInput('idBase', 'deadline-at');
    fixture.detectChanges();

    const input = rootOf(fixture).querySelector<HTMLInputElement>('input')!;
    input.value = '25:90';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(input.classList.contains('invalid')).toBe(true);
    expect(fixture.componentInstance.value()).toBe('');

    const toggle = rootOf(fixture).querySelector<HTMLButtonElement>('.tc-btn')!;
    toggle.click();
    fixture.detectChanges();
    const option = rootOf(fixture).querySelector<HTMLLIElement>('[data-t="14:30"]')!;
    expect(option.getAttribute('role')).toBe('option');
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('14:30');
    expect(input.classList.contains('invalid')).toBe(false);
    expect(rootOf(fixture).querySelector('[role="listbox"]')?.hasAttribute('hidden')).toBe(true);
  });
});
