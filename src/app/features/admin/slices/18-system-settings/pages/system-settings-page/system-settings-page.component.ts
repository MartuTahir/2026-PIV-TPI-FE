import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of } from 'rxjs';

import {
  GenericButton,
  GenericEmptyState,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';

import {
  DATE_TIME_FORMATS,
  NUMBER_LOCALES,
  SettingChange,
  SystemSettingsDraft,
  SystemSettingsErrors,
  TIME_ZONES,
  changedSettings,
  formatDatePreview,
  formatNumberPreview,
  isDirty,
  toDraft,
  validateReportLimits,
  withCurrent,
  zoneOffset,
} from '../../data-access/system-settings-form';
import {
  ReportLimitChange,
  SettingFieldChange,
  SystemSettingsFormComponent,
} from '../../ui/system-settings-form/system-settings-form.component';

/** Outcome of one PUT of a save: the change and, when it failed, why. */
interface SaveResult {
  change: SettingChange;
  error: unknown;
}

/** Locale of the date previews: month and am/pm names follow the drafted language. */
const previewLocale = (language: string): string => (language === 'en' ? 'en-US' : 'es-AR');

/** Translation key of the message shown next to a setting the backend did not save. */
export function saveErrorKey(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 400) return 'admin.settings.errors.rejected';
    if (error.status === 403) return 'admin.settings.errors.forbidden';
    if (error.status === 0) return 'admin.settings.errors.network';
  }
  return 'admin.settings.errors.unexpected';
}

/**
 * ADMIN screen of the system settings (HU19, S3-11): language, time zone, date and number
 * formats and the report limits of the whole platform. Replaces the visual mockup that lived
 * in `pages/global-config-page`. Each changed setting is saved with its own PUT, so a value the
 * backend rejects keeps its error next to the field while the others are applied.
 */
@Component({
  selector: 'app-system-settings-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    SystemSettingsFormComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './system-settings-page.component.html',
  styleUrl: './system-settings-page.component.css',
})
export class SystemSettingsPageComponent {
  private readonly settingsService = inject(SystemSettingsService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly form = viewChild(SystemSettingsFormComponent);

  /** One placeholder per group of the form while the settings load. */
  protected readonly skeletonGroups = ['region', 'dates', 'reports'] as const;

  protected readonly isLoaded = this.settingsService.isLoaded;
  protected readonly hasLoadError = this.settingsService.hasLoadError;

  /** What the admin is editing; it starts over from the saved settings whenever they change. */
  protected readonly draft = linkedSignal<SystemSettingsDraft>(() =>
    toDraft(this.settingsService.settings()),
  );

  /** Errors the backend answered on the last save, by field. */
  private readonly saveErrors = signal<SystemSettingsErrors>({});

  protected readonly saving = signal(false);

  protected readonly errors = computed<SystemSettingsErrors>(() => ({
    ...this.saveErrors(),
    ...validateReportLimits(this.draft().reportLimits),
  }));

  protected readonly dirty = computed(() => isDirty(this.draft(), this.settingsService.settings()));

  protected readonly datePreview = computed(() => {
    const { dateTimeFormat, timeZone, language } = this.draft();
    return formatDatePreview(dateTimeFormat, timeZone, previewLocale(language));
  });

  protected readonly numberPreview = computed(() => formatNumberPreview(this.draft().numberLocale));

  protected readonly languageOptions = computed<GenericSelectOption[]>(() =>
    withCurrent(['es', 'en'], this.draft().language).map(language => ({
      value: language,
      label: this.i18n.has(`admin.settings.languages.${language}`)
        ? this.i18n.t(`admin.settings.languages.${language}`)
        : language,
    })),
  );

  protected readonly timeZoneOptions = computed<GenericSelectOption[]>(() =>
    withCurrent(TIME_ZONES, this.settingsService.settings().timeZone).map(zone => ({
      value: zone,
      label: `${zone.replaceAll('_', ' ')} (GMT ${this.formatOffset(zoneOffset(zone))})`,
    })),
  );

  protected readonly dateTimeFormatOptions = computed<GenericSelectOption[]>(() => {
    const { timeZone, language } = this.draft();
    return withCurrent(DATE_TIME_FORMATS, this.settingsService.settings().dateTimeFormat).map(
      pattern => {
        const preview = formatDatePreview(pattern, timeZone, previewLocale(language));
        return { value: pattern, label: preview ? `${preview} — ${pattern}` : pattern };
      },
    );
  });

  protected readonly numberLocaleOptions = computed<GenericSelectOption[]>(() =>
    withCurrent(NUMBER_LOCALES, this.settingsService.settings().numberLocale).map(locale => {
      const preview = formatNumberPreview(locale);
      return { value: locale, label: preview ? `${preview} — ${locale}` : locale };
    }),
  );

  protected retry(): void {
    this.settingsService.reload();
  }

  protected onFieldChange({ field, value }: SettingFieldChange): void {
    this.draft.update(draft => ({ ...draft, [field]: value }));
    this.clearSaveError(field);
  }

  protected onLimitChange({ field, value }: ReportLimitChange): void {
    this.draft.update(draft => ({
      ...draft,
      reportLimits: { ...draft.reportLimits, [field]: value },
    }));
    this.clearSaveError('reportLimits');
  }

  protected discard(): void {
    this.draft.set(toDraft(this.settingsService.settings()));
    this.saveErrors.set({});
  }

  protected save(): void {
    if (Object.keys(validateReportLimits(this.draft().reportLimits)).length > 0) {
      this.form()?.focusFirstInvalid();
      return;
    }
    const changes = changedSettings(this.draft(), this.settingsService.settings());
    if (changes.length === 0) return;

    const attempted = this.draft();
    this.saving.set(true);
    this.saveErrors.set({});
    forkJoin(
      changes.map(change =>
        this.settingsService.update(change.key, change.value).pipe(
          map((): SaveResult => ({ change, error: null })),
          catchError((error: unknown) => of<SaveResult>({ change, error })),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(results => this.applyResults(results, attempted));
  }

  private applyResults(results: SaveResult[], attempted: SystemSettingsDraft): void {
    this.saving.set(false);
    const failed = results.filter(result => result.error !== null);

    // The saved settings changed, so the draft started over from them: the rejected values come
    // back, so the admin can fix them instead of typing them again.
    this.draft.update(draft => {
      const next = { ...draft };
      for (const { change } of failed) {
        Object.assign(next, { [change.field]: attempted[change.field] });
      }
      return next;
    });
    this.saveErrors.set(
      Object.fromEntries(failed.map(({ change, error }) => [change.field, saveErrorKey(error)])),
    );

    if (failed.length === 0) {
      this.toast.success(
        this.i18n.t('admin.settings.messages.saved'),
        this.i18n.t('admin.settings.messages.savedDetail'),
      );
      return;
    }
    if (failed.length < results.length) {
      this.toast.warning(
        this.i18n.t('admin.settings.messages.partial'),
        this.i18n.t('admin.settings.messages.partialDetail'),
      );
    } else {
      this.toast.error(
        this.i18n.t('admin.settings.messages.failed'),
        this.i18n.t('admin.settings.messages.partialDetail'),
      );
    }
    this.form()?.focusFirstInvalid();
  }

  private clearSaveError(field: keyof SystemSettingsDraft): void {
    if (this.saveErrors()[field]) {
      this.saveErrors.update(({ [field]: _cleared, ...rest }) => rest);
    }
  }

  /** "-0300" → "-03:00". */
  private formatOffset(offset: string): string {
    return `${offset.slice(0, 3)}:${offset.slice(3)}`;
  }
}
