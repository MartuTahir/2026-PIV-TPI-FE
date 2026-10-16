import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';

import { GenericButton, GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

import {
  MAX_PERIOD_DAYS,
  ReportLimitField,
  SystemSettingsDraft,
  SystemSettingsErrors,
} from '../../data-access/system-settings-form';

/** A change to one of the select-backed settings. */
export interface SettingFieldChange {
  field: 'language' | 'timeZone' | 'dateTimeFormat' | 'numberLocale';
  value: string;
}

/** A change to one of the report limits. */
export interface ReportLimitChange {
  field: ReportLimitField;
  value: string;
}

/**
 * Form of the system settings (HU19): language and region, date and time, and the report
 * limits. Presentational: the page owns the draft, the validation and the saving.
 */
@Component({
  selector: 'app-system-settings-form',
  standalone: true,
  imports: [GenericButton, GenericInput, GenericSelect, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './system-settings-form.component.html',
  styleUrl: './system-settings-form.component.css',
})
export class SystemSettingsFormComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly draft = input.required<SystemSettingsDraft>();
  readonly errors = input<SystemSettingsErrors>({});
  readonly languageOptions = input.required<GenericSelectOption[]>();
  readonly timeZoneOptions = input.required<GenericSelectOption[]>();
  readonly dateTimeFormatOptions = input.required<GenericSelectOption[]>();
  readonly numberLocaleOptions = input.required<GenericSelectOption[]>();
  /** How a date looks with the drafted pattern and zone; null when it cannot be shown. */
  readonly datePreview = input<string | null>(null);
  /** How a number looks with the drafted locale; null when it cannot be shown. */
  readonly numberPreview = input<string | null>(null);
  readonly dirty = input(false);
  readonly saving = input(false);

  readonly fieldChange = output<SettingFieldChange>();
  readonly limitChange = output<ReportLimitChange>();
  readonly save = output<void>();
  readonly discard = output<void>();

  protected readonly maxDays = MAX_PERIOD_DAYS;

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.dirty() && !this.saving()) {
      this.save.emit();
    }
  }

  /** Moves focus to the first control marked invalid, once the errors are on screen. */
  focusFirstInvalid(): void {
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }
}
