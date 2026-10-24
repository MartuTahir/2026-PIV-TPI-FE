import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import { I18nPort } from '../../../../core/i18n';

const WEEKDAY_KEYS = [
  'challengeCreate.ui.dateTime.weekdays.monday',
  'challengeCreate.ui.dateTime.weekdays.tuesday',
  'challengeCreate.ui.dateTime.weekdays.wednesday',
  'challengeCreate.ui.dateTime.weekdays.thursday',
  'challengeCreate.ui.dateTime.weekdays.friday',
  'challengeCreate.ui.dateTime.weekdays.saturday',
  'challengeCreate.ui.dateTime.weekdays.sunday',
] as const;

export const CHALLENGE_CLOCK = new InjectionToken<() => Date>('CHALLENGE_CLOCK', {
  factory: (): (() => Date) => () => new Date(),
});

interface CalendarDay {
  readonly iso: string;
  readonly day: number;
  readonly disabled: boolean;
  readonly selected: boolean;
  readonly today: boolean;
  readonly focused: boolean;
  readonly label: string;
}

@Component({
  selector: 'app-challenge-date-combo',
  standalone: true,
  templateUrl: './challenge-date-combo.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDateComboComponent {
  private static nextCalendarId = 0;
  protected readonly calendarId = `challenge-date-calendar-${ChallengeDateComboComponent.nextCalendarId++}`;
  readonly value = model('');
  readonly min = input('');
  readonly disabled = input(false);
  readonly ariaLabel = input.required<string>();
  readonly invalid = input(false);

  protected readonly expanded = signal(false);
  protected readonly visibleValue = signal('');
  protected readonly locallyInvalid = signal(false);
  private readonly clock = inject(CHALLENGE_CLOCK);
  protected readonly monthDate = signal<Date>(this.clock());
  protected readonly focusedDay = signal('');
  protected readonly days = signal<readonly (CalendarDay | null)[]>([]);
  private readonly i18n = inject(I18nPort);

  constructor() {
    effect(() => {
      const value = this.value();
      const active = document.activeElement;
      if (!(active instanceof HTMLInputElement) || !active.classList.contains('dc-in')) {
        this.visibleValue.set(this.formatDate(value));
      }
    });
  }

  protected get weekdays(): readonly string[] {
    return WEEKDAY_KEYS.map(key => this.i18n.t(key));
  }

  protected get previousMonthLabel(): string {
    return this.i18n.t('challengeCreate.ui.dateTime.previousMonth');
  }

  protected get nextMonthLabel(): string {
    return this.i18n.t('challengeCreate.ui.dateTime.nextMonth');
  }

  protected get calendarLabel(): string {
    return this.i18n.t('challengeCreate.ui.dateTime.calendarLabel');
  }

  protected get openCalendarLabel(): string {
    return this.i18n.t('challengeCreate.ui.dateTime.openCalendar');
  }

  protected get monthLabel(): string {
    const date = this.monthDate();
    const month = new Intl.DateTimeFormat(this.i18n.locale(), { month: 'long' }).format(date);
    return `${month} ${date.getFullYear()}`;
  }

  protected get todayIso(): string {
    return this.iso(this.clock());
  }

  protected onTextInput(event: Event): void {
    this.visibleValue.set((event.target as HTMLInputElement).value);
  }

  protected onTextChange(): void {
    this.commitTyped();
  }

  protected onTextKeydown(event: KeyboardEvent): void {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      (event.key === ' ' && !this.visibleValue())
    ) {
      event.preventDefault();
      this.open();
    }
    if (event.key === 'Enter') {
      const parsed = this.parseDate(this.visibleValue());
      if (parsed === null || (parsed && parsed < this.effectiveMin)) {
        this.visibleInvalid(true);
        return;
      }
      event.preventDefault();
      this.setValue(parsed);
    }
  }

  protected toggleCalendar(inputElement: HTMLInputElement): void {
    if (this.expanded()) this.close(inputElement);
    else this.open();
  }

  protected selectDay(day: CalendarDay, inputElement: HTMLInputElement): void {
    if (day.disabled) return;
    this.setValue(day.iso);
    this.close(inputElement);
  }

  protected shiftMonth(months: number): void {
    const current = this.monthDate();
    const oldDay = this.focusedDay() ? this.fromIso(this.focusedDay()).getDate() : 1;
    const next = new Date(current.getFullYear(), current.getMonth() + months, 1);
    const finalDay = Math.min(
      oldDay,
      new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate(),
    );
    const candidate = this.iso(new Date(next.getFullYear(), next.getMonth(), finalDay));
    const target = candidate < this.effectiveMin ? this.effectiveMin : candidate;
    this.focusedDay.set(target);
    const view = this.fromIso(target);
    view.setDate(1);
    this.monthDate.set(view);
    this.renderDays();
    this.focusDay(target);
  }

  protected onCalendarKeydown(event: KeyboardEvent, inputElement: HTMLInputElement): void {
    const delta: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [-7, 0],
      ArrowDown: [7, 0],
      PageUp: [0, -1],
      PageDown: [0, 1],
    };
    const move = delta[event.key];
    if (move) {
      event.preventDefault();
      this.move(...move);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const weekday = (this.fromIso(this.focusedDay()).getDay() + 6) % 7;
      this.move(event.key === 'Home' ? -weekday : 6 - weekday, 0);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(inputElement);
    } else if (event.key === 'Tab') {
      this.expanded.set(false);
    }
  }

  protected close(inputElement?: HTMLInputElement): void {
    this.expanded.set(false);
    inputElement?.focus();
  }

  private get effectiveMin(): string {
    return this.min() || this.todayIso;
  }

  private open(): void {
    const focus = this.value() || this.effectiveMin;
    this.focusedDay.set(focus);
    const view = this.fromIso(focus);
    view.setDate(1);
    this.monthDate.set(view);
    this.renderDays();
    this.expanded.set(true);
    this.focusDay(focus);
  }

  private move(days: number, months: number): void {
    const date = this.fromIso(this.focusedDay());
    if (months) date.setMonth(date.getMonth() + months);
    date.setDate(date.getDate() + days);
    const candidate = this.iso(date);
    const focus = candidate < this.effectiveMin ? this.effectiveMin : candidate;
    this.focusedDay.set(focus);
    const view = this.fromIso(focus);
    view.setDate(1);
    this.monthDate.set(view);
    this.renderDays();
    this.focusDay(focus);
  }

  private focusDay(value: string): void {
    globalThis.setTimeout(() => {
      document.querySelector<HTMLButtonElement>(`#${this.calendarId} [data-d="${value}"]`)?.focus();
    });
  }

  private renderDays(): void {
    const view = this.monthDate();
    const year = view.getFullYear();
    const month = view.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const dayCount = new Date(year, month + 1, 0).getDate();
    const monthName = new Intl.DateTimeFormat(this.i18n.locale(), { month: 'long' }).format(view);
    const result: (CalendarDay | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= dayCount; day += 1) {
      const iso = this.iso(new Date(year, month, day));
      result.push({
        iso,
        day,
        disabled: iso < this.effectiveMin,
        selected: iso === this.value(),
        today: iso === this.todayIso,
        focused: iso === this.focusedDay(),
        label: `${day} ${this.i18n.t('challengeCreate.ui.dateTime.of')} ${monthName}`,
      });
    }
    this.days.set(result);
  }

  private commitTyped(): void {
    const parsed = this.parseDate(this.visibleValue());
    if (parsed === null || (parsed && parsed < this.effectiveMin)) {
      this.visibleInvalid(true);
      return;
    }
    this.setValue(parsed);
  }

  private setValue(value: string): void {
    this.value.set(value);
    this.visibleValue.set(this.formatDate(value));
    this.visibleInvalid(false);
  }

  private visibleInvalid(isInvalid: boolean): void {
    this.locallyInvalid.set(isInvalid);
  }

  private parseDate(value: string): string | null {
    const input = value.trim();
    if (!input) return '';
    const parts = input
      .split(/[/ .-]/)
      .filter(Boolean)
      .map(Number);
    if (parts.length < 2 || parts.some(Number.isNaN)) return null;
    const [day, month, parsedYear] = parts;
    let year = parsedYear;
    const noYear = year === undefined;
    year ??= Number(this.todayIso.slice(0, 4));
    if (year < 100) year += 2000;
    let date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    if (noYear && this.iso(date) < this.todayIso) date = new Date(year + 1, month - 1, day);
    return this.iso(date);
  }

  private formatDate(value: string): string {
    if (!value) return '';
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  private iso(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private fromIso(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
}
