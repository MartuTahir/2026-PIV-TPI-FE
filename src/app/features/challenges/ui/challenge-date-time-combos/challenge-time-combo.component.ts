import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import { I18nPort } from '../../../../core/i18n';

const TIMES = Array.from({ length: 49 }, (_, index) =>
  index === 48 ? '23:59' : `${String(index >> 1).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
).sort();

interface TimeOption {
  readonly value: string;
  readonly selected: boolean;
  readonly active: boolean;
}

@Component({
  selector: 'app-challenge-time-combo',
  standalone: true,
  templateUrl: './challenge-time-combo.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeTimeComboComponent {
  private static readonly baseIdPattern = /^[A-Za-z][A-Za-z0-9_-]*$/;
  readonly value = model('');
  readonly disabled = input(false);
  readonly ariaLabel = input.required<string>();
  readonly invalid = input(false);
  readonly idBase = input.required<string>();

  protected readonly expanded = signal(false);
  protected readonly textValue = signal('');
  protected readonly locallyInvalid = signal(false);
  protected readonly options = signal<readonly TimeOption[]>([]);
  protected readonly activeIndex = signal(-1);
  private readonly i18n = inject(I18nPort);

  constructor() {
    effect(() => {
      const value = this.value();
      const active = document.activeElement;
      if (!(active instanceof HTMLInputElement) || active.getAttribute('role') !== 'combobox') {
        this.textValue.set(value);
      }
    });
  }

  protected listId(): string {
    return `${ChallengeTimeComboComponent.baseIdPattern.test(this.idBase()) ? this.idBase() : 'challenge-time'}-list`;
  }

  protected optionId(value: string): string {
    return `${this.listId().slice(0, -5)}-${value.replace(':', '')}`;
  }

  protected get buttonLabel(): string {
    return this.i18n.t('challengeCreate.ui.dateTime.showTimes');
  }

  protected onInput(event: Event): void {
    this.textValue.set((event.target as HTMLInputElement).value);
    this.locallyTyped = true;
    this.open(this.textValue());
    this.activeIndex.set(-1);
    this.updateOptions();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.expanded()) {
        this.open();
        return;
      }
      this.activeIndex.set(
        Math.max(
          0,
          Math.min(
            this.options().length - 1,
            this.activeIndex() + (event.key === 'ArrowDown' ? 1 : -1),
          ),
        ),
      );
      this.updateOptions();
    } else if (event.key === 'Enter' && this.expanded()) {
      event.preventDefault();
      const option = this.options()[this.activeIndex()];
      this.commit(option && !this.locallyTyped ? option.value : this.textValue());
      this.locallyTyped = false;
    } else if (event.key === 'Escape' && this.expanded()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.key === 'Tab' && (this.expanded() || this.textValue())) {
      this.commit(this.textValue());
    }
  }

  protected toggleList(inputElement: HTMLInputElement): void {
    if (this.expanded()) this.close();
    else this.open();
    inputElement.focus();
  }

  protected selectTime(value: string, event: MouseEvent): void {
    event.preventDefault();
    this.commit(value);
    this.locallyTyped = false;
  }

  protected closeOnBlur(box: HTMLElement): void {
    globalThis.setTimeout(() => {
      if (!box.contains(document.activeElement)) {
        if (this.textValue()) this.commit(this.textValue());
        this.close();
      }
    }, 120);
  }

  private locallyTyped = false;

  private open(filter?: string): void {
    const digits = (filter ?? '').replace(/\D/g, '');
    const prefix =
      digits.length > 2 ? digits.padStart(4, '0').slice(0, 4) : digits.padStart(2, '0').slice(0, 2);
    const matches = TIMES.filter(
      time =>
        !digits ||
        time.replace(':', '').startsWith(prefix) ||
        time.replace(':', '').startsWith(digits),
    );
    const list = matches.length ? matches : TIMES;
    this.options.set(
      list.map(time => ({ value: time, selected: time === this.textValue(), active: false })),
    );
    this.expanded.set(true);
    this.activeIndex.set(
      Math.max(
        0,
        list.findIndex(time => time === this.textValue()),
      ),
    );
    this.updateOptions();
  }

  private updateOptions(): void {
    this.options.update(options =>
      options.map((option, index) => ({ ...option, active: index === this.activeIndex() })),
    );
  }

  private close(): void {
    this.expanded.set(false);
  }

  private commit(value: string): void {
    const normalized = this.normTime(value);
    if (normalized === null) {
      this.locallyInvalid.set(true);
      return;
    }
    this.locallyInvalid.set(false);
    this.value.set(normalized);
    this.textValue.set(normalized);
    this.close();
  }

  private normTime(value: string): string | null {
    const input = String(value).trim().replace(/[.h]/g, ':');
    if (!input) return '';
    let hour: string;
    let minute: string;
    if (input.includes(':')) [hour, minute] = input.split(':');
    else if (input.length <= 2) {
      hour = input;
      minute = '0';
    } else {
      hour = input.slice(0, input.length - 2);
      minute = input.slice(-2);
    }
    const hours = Number(hour);
    const minutes = Number(minute);
    if (
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 ||
      hours > 23 ||
      minutes < 0 ||
      minutes > 59
    ) {
      return null;
    }
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
}
