import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { DatePipe } from '@angular/common';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericIconButton,
  GenericImportButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSwitch,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  ORGANIZATION_LOGO_ACCEPT,
  normalizeDomainString,
} from '../../../../../../core/config/system-settings';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { environment } from '../../../../../../../environments/environment';

import {
  MAX_PERIOD_DAYS,
  MAX_TRUSTED_DEVICES,
  ReportLimitField,
  SystemSettingsDraft,
  SystemSettingsErrors,
  TimeCycle,
  applyTimeCycle,
  extractTimeCycle,
  parseDomainInputs,
  readOrganizationLogo,
  validateNewDomainInput,
  validateOrganizationLogoFile,
} from '../../data-access/system-settings-form';
import { SYSTEM_SETTINGS_HELP_TOPICS } from '../../help-topics';

/** A change to one of the select-backed, text-backed or file-backed settings. */
export interface SettingFieldChange {
  field:
    | 'organizationLogo'
    | 'language'
    | 'timeZone'
    | 'dateTimeFormat'
    | 'numberLocale'
    | 'institutionalDomain';
  value: string;
}

/**
 * How the drafted settings look, for the preview beside the form. A value that cannot be shown
 * (an unknown pattern or locale, report limits still invalid) is null.
 */
export interface SettingsPreview {
  language: string;
  timeZone: string;
  date: string | null;
  number: string | null;
  period: { days: string; min: string; max: string } | null;
  institutionalDomains: string[] | null;
  institutionalDomain: string | null;
  /** Whether students must link a repository provider; null while it is not loaded. */
  gitLinkRequired: boolean | null;
  /** Maximum of trusted devices per user (0 = off); null while it is not loaded or invalid. */
  trustedDevices: number | null;
}

/**
 * The repository linking switch. It lives in users-service, not in the system settings, so it
 * loads and fails on its own; `error` is the translation key of the last failed save.
 */
export type GitLinkField =
  | { status: 'loading' }
  | { status: 'failed' }
  | {
      status: 'ready';
      required: boolean;
      updatedAt: string | null;
      updatedByName: string | null;
      error: string | null;
    };

/**
 * The maximum of trusted devices (PAR-27). It lives in the parameters registry, not in the system
 * settings, so it loads and fails on its own; `value` is what the field shows (text until it is
 * saved) and `error` the translation key of its problem, if it has one to show.
 */
export type TrustedDevicesField =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; value: string; error: string | null };

/** A change to one of the report limits. */
export interface ReportLimitChange {
  field: ReportLimitField;
  value: string;
}

/**
 * Form of the system settings (HU19): language and region, formats, and the report limits.
 * Presentational: the page owns the draft, the validation and the saving.
 */
@Component({
  selector: 'app-system-settings-form',
  standalone: true,
  imports: [
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericIcon,
    GenericIconButton,
    GenericImportButton,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericSwitch,
    GenericTitle,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './system-settings-form.component.html',
  styleUrl: './system-settings-form.component.css',
})
export class SystemSettingsFormComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);
  private readonly status = viewChild<ElementRef<HTMLElement>>('status');
  private readonly limitsError = viewChild<string, ElementRef<HTMLElement>>('limitsError', {
    read: ElementRef,
  });
  private readonly gitLinkError = viewChild<string, ElementRef<HTMLElement>>('gitLinkError', {
    read: ElementRef,
  });

  readonly draft = input.required<SystemSettingsDraft>();
  readonly errors = input<SystemSettingsErrors>({});
  readonly languageOptions = input.required<GenericSelectOption[]>();
  readonly timeZoneOptions = input.required<GenericSelectOption[]>();
  readonly dateTimeFormatOptions = input.required<GenericSelectOption[]>();
  readonly numberLocaleOptions = input.required<GenericSelectOption[]>();
  /** How the drafted settings look; shown beside the form, with the actions. */
  readonly preview = input.required<SettingsPreview>();
  readonly dirty = input(false);
  readonly saving = input(false);
  /** What is pending, named by setting; empty when nothing changed. */
  readonly pendingSummary = input('');
  /** When this session last saved; empty before the first save. */
  readonly savedNote = input('');
  readonly gitLink = input<GitLinkField>({ status: 'loading' });
  readonly trustedDevices = input<TrustedDevicesField>({ status: 'loading' });

  /** Active clock cycle (12h vs 24h) derived from current date-time pattern. */
  readonly timeCycle = computed(() => extractTimeCycle(this.draft().dateTimeFormat));

  /** Options to select 24-hour vs 12-hour clock format. */
  readonly timeCycleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: '24h',
        label: this.i18n.t('admin.settings.fields.timeCycle.format24'),
      },
      {
        value: '12h',
        label: this.i18n.t('admin.settings.fields.timeCycle.format12'),
      },
    ];
  });

  /** `accept` of the logo picker: SVG, PNG and WebP. */
  readonly logoAccept = ORGANIZATION_LOGO_ACCEPT;

  /** The logo field is offered only when its flag is on (SYS-07). */
  readonly logoEnabled = environment.organizationLogoEnabled;

  /**
   * Problem of the last picked logo, as a translation key. It resets when the draft's logo
   * changes, so a kept or discarded pick never leaves a stale error behind.
   */
  protected readonly logoError = linkedSignal<string, string | null>({
    source: () => this.draft().organizationLogo,
    computation: () => null,
  });

  /** Candidate domain typed into the add-domain input. */
  readonly newDomain = signal('');
  readonly newDomainError = signal<string | null>(null);

  readonly fieldChange = output<SettingFieldChange>();
  readonly gitLinkChange = output<boolean>();
  readonly gitLinkRetry = output<void>();
  readonly trustedDevicesChange = output<string>();
  /** The field lost focus: the page starts showing its problem from then on. */
  readonly trustedDevicesBlur = output<void>();
  readonly trustedDevicesRetry = output<void>();
  readonly limitChange = output<ReportLimitChange>();
  /** A limit lost focus: the page starts showing its problem from then on. */
  readonly limitBlur = output<ReportLimitField>();
  readonly domainsChange = output<string[]>();
  readonly domainBlur = output<void>();
  readonly save = output<void>();
  readonly discard = output<void>();

  protected readonly maxDays = MAX_PERIOD_DAYS;
  protected readonly maxTrustedDevices = MAX_TRUSTED_DEVICES;
  /** Help of the concepts of this screen (language, time zone, report period). */
  readonly help = input(SYSTEM_SETTINGS_HELP_TOPICS);

  protected onTimeCycleChange(newCycle: string): void {
    const updated = applyTimeCycle(this.draft().dateTimeFormat, newCycle as TimeCycle);
    this.fieldChange.emit({ field: 'dateTimeFormat', value: updated });
  }

  protected onLogoSelected(files: File[]): void {
    const file = files[0];
    if (!file) return;
    const error = validateOrganizationLogoFile(file);
    if (error) {
      this.logoError.set(error);
      return;
    }
    this.logoError.set(null);
    void readOrganizationLogo(file)
      .then(dataUrl => this.fieldChange.emit({ field: 'organizationLogo', value: dataUrl }))
      .catch(() => this.logoError.set('admin.settings.errors.logoReadFailed'));
  }

  protected removeLogo(): void {
    this.fieldChange.emit({ field: 'organizationLogo', value: '' });
  }

  protected onNewDomainInput(value: string): void {
    this.newDomain.set(value);
    if (this.newDomainError()) {
      this.newDomainError.set(null);
    }
  }

  protected addDomain(): void {
    const raw = this.newDomain().trim();
    if (!raw) return;

    const parsed = parseDomainInputs(raw);
    if (parsed.length === 0) return;

    const current = [...this.draft().institutionalDomains];
    for (const item of parsed) {
      const err = validateNewDomainInput(item, current);
      if (err) {
        this.newDomainError.set(err);
        return;
      }
      current.push(item);
    }

    this.domainsChange.emit(current);
    this.newDomain.set('');
    this.newDomainError.set(null);
  }

  protected removeDomain(domainToRemove: string): void {
    const updated = this.draft().institutionalDomains.filter(
      d => normalizeDomainString(d) !== normalizeDomainString(domainToRemove),
    );
    this.domainsChange.emit(updated);
  }

  /**
   * If the user typed a valid domain in the add-input but didn't click "Agregar" before saving,
   * commits it. If candidate was invalid or duplicate, leaves it without blocking saving valid domains.
   */
  commitPendingDomainInput(): void {
    const raw = this.newDomain().trim();
    if (!raw) return;

    const parsed = parseDomainInputs(raw);
    if (parsed.length === 0) return;

    const current = [...this.draft().institutionalDomains];
    let allValid = true;
    for (const item of parsed) {
      const err = validateNewDomainInput(item, current);
      if (err) {
        allValid = false;
        break;
      }
      current.push(item);
    }

    if (allValid) {
      this.domainsChange.emit(current);
      this.newDomain.set('');
      this.newDomainError.set(null);
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.commitPendingDomainInput();
    if (!this.saving()) {
      this.save.emit();
    }
  }

  /**
   * Moves focus to the first control marked invalid, once the errors are on screen. A period or a
   * switch the backend rejected marks no single field, so focus then goes to its message.
   */
  focusFirstInvalid(): void {
    afterNextRender(
      () => {
        const invalid = this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]');
        (
          invalid ??
          this.limitsError()?.nativeElement ??
          this.gitLinkError()?.nativeElement
        )?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Moves focus back to the save button, e.g. when the admin steps back from a confirmation. */
  focusSave(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('button[type="submit"]')?.focus(),
      { injector: this.injector },
    );
  }

  /** Moves focus to the status line, so the result of a save is read where the admin is. */
  focusStatus(): void {
    afterNextRender(() => this.status()?.nativeElement.focus(), { injector: this.injector });
  }
}
