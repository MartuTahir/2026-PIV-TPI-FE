import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, LangCode, SUPPORTED_LANGS, TPipe } from '../../../../../../core/i18n';
import { Role } from '../../../../../../core/models/auth.model';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { AdminTermsService } from '../../data-access/admin-terms.service';
import {
  AdminTermsSections,
  AdminTermsVersion,
  emptySections,
  LocalizedText,
} from '../../data-access/admin-terms.model';

const ROLES: Role[] = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];

interface Draft {
  id: string | null;
  /** Admin-chosen public identifier - required by the backend on create, empty until typed. */
  versionCode: string;
  changeSummary: LocalizedText;
  sections: AdminTermsSections;
}

function emptyDraft(): Draft {
  return { id: null, versionCode: '', changeSummary: {}, sections: emptySections() };
}

function draftFrom(version: AdminTermsVersion): Draft {
  return {
    id: version.id,
    versionCode: version.versionCode ?? '',
    changeSummary: { ...version.changeSummary },
    sections: {
      STUDENT: { ...version.sections.STUDENT },
      PROFESSOR: { ...version.sections.PROFESSOR },
      GESTOR: { ...version.sections.GESTOR },
      ADMIN: { ...version.sections.ADMIN },
    },
  };
}

/**
 * A fresh draft (`id: null`) seeded with another version's text, for "new from active".
 * The version code is NOT copied - it is the active version's own code, and a new
 * version needs its own, distinct one (the backend rejects a duplicate).
 */
function draftCopyOf(version: AdminTermsVersion): Draft {
  return { ...draftFrom(version), id: null, versionCode: '' };
}

/** Converts a `datetime-local` input value (admin's local time) to a UTC ISO instant. */
function localInputToUtcIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Converts a UTC ISO instant to the value a `datetime-local` input expects, in local time. */
function utcIsoToLocalInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * TyC admin panel (DEC-T07, ADMIN only — `manageTerms`). Create/edit a draft with every
 * role's text in every supported locale, schedule/cancel it (scenario 7c: only one
 * `SCHEDULED` at a time), delete a draft that never left `DRAFT`, and tune the cooldown
 * settings (DEC-T05/T12).
 */
@Component({
  selector: 'app-legal-terms-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericSegmented,
    GenericSpinner,
    GenericTextarea,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './legal-terms-page.component.html',
  styleUrl: './legal-terms-page.component.css',
})
export class LegalTermsPageComponent {
  private readonly adminTerms = inject(AdminTermsService);
  private readonly i18n = inject(I18nPort);

  protected readonly roles = ROLES;
  protected readonly supportedLangs = SUPPORTED_LANGS;

  protected readonly versionsResource = this.adminTerms.versionsResource();
  protected readonly versions = computed(() => this.versionsResource.value() ?? []);
  protected readonly scheduledVersion = computed(
    () => this.versions().find(version => version.status === 'SCHEDULED') ?? null,
  );
  protected readonly drafts = computed(() =>
    this.versions().filter(version => version.status === 'DRAFT'),
  );
  protected readonly published = computed(() =>
    this.versions().filter(version => version.status !== 'DRAFT'),
  );
  protected readonly activeVersion = computed(
    () => this.versions().find(version => version.status === 'ACTIVE') ?? null,
  );

  protected readonly settingsResource = this.adminTerms.settingsResource();
  protected readonly fallbackLocale = computed<LangCode>(
    () => this.settingsResource.value()?.fallbackLocale ?? 'es',
  );

  protected readonly editing = signal<Draft | null>(null);
  protected readonly editingLocale = signal<Record<Role, LangCode>>({
    STUDENT: this.fallbackLocale(),
    PROFESSOR: this.fallbackLocale(),
    GESTOR: this.fallbackLocale(),
    ADMIN: this.fallbackLocale(),
  });
  protected readonly summaryLocale = signal<LangCode>(this.fallbackLocale());
  /** Locale the published/drafts lists display their summary in — independent of the app's own language. */
  protected readonly viewLocale = signal<LangCode>(this.fallbackLocale());
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly missingLocales = computed(() => {
    const draft = this.editing();
    if (!draft) return [];
    const missing = new Set<LangCode>();
    for (const lang of SUPPORTED_LANGS) {
      if (lang === this.fallbackLocale()) continue;
      const summaryMissing = !draft.changeSummary[lang]?.trim();
      const sectionMissing = ROLES.some(role => !draft.sections[role][lang]?.trim());
      if (summaryMissing || sectionMissing) missing.add(lang);
    }
    return [...missing];
  });

  protected readonly schedulingId = signal<string | null>(null);
  protected readonly effectiveFromInput = signal('');
  protected readonly enforcementDateInput = signal('');
  protected readonly scheduleError = signal<string | null>(null);

  protected readonly deleteCandidate = signal<AdminTermsVersion | null>(null);
  protected readonly deleting = signal(false);

  protected readonly settingsMinDays = signal<string>('');
  protected readonly settingsSaving = signal(false);
  protected readonly settingsError = signal<string | null>(null);

  protected roleLabel(role: Role): string {
    this.i18n.lang();
    return this.i18n.t(`navbar.roles.${role}`);
  }

  protected localeSegmentOptions(): GenericSegmentedOption[] {
    return SUPPORTED_LANGS.map(lang => ({ value: lang, label: lang.toUpperCase() }));
  }

  /** True when a locale other than the fallback is missing this role's text (shows the fallback instead of nothing). */
  protected sectionMissing(role: Role, lang: LangCode): boolean {
    return lang !== this.fallbackLocale() && !this.editing()?.sections[role][lang]?.trim();
  }

  protected setEditingLocale(role: Role, lang: string): void {
    this.editingLocale.update(current => ({ ...current, [role]: lang as LangCode }));
  }

  protected sectionValue(role: Role): string {
    const lang = this.editingLocale()[role];
    return this.editing()?.sections[role][lang] ?? '';
  }

  protected setSectionValue(role: Role, value: string): void {
    const lang = this.editingLocale()[role];
    this.editing.update(draft => {
      if (!draft) return draft;
      return {
        ...draft,
        sections: { ...draft.sections, [role]: { ...draft.sections[role], [lang]: value } },
      };
    });
  }

  protected setSummaryLocale(lang: string): void {
    this.summaryLocale.set(lang as LangCode);
  }

  protected setViewLocale(lang: string): void {
    this.viewLocale.set(lang as LangCode);
  }

  /** The list row's summary in `viewLocale()`, falling back to the fallback locale when missing. */
  protected viewSummary(version: AdminTermsVersion): string {
    return (
      version.changeSummary[this.viewLocale()] ?? version.changeSummary[this.fallbackLocale()] ?? ''
    );
  }

  protected summaryValue(): string {
    return this.editing()?.changeSummary[this.summaryLocale()] ?? '';
  }

  protected setSummaryValue(value: string): void {
    const lang = this.summaryLocale();
    this.editing.update(draft =>
      draft ? { ...draft, changeSummary: { ...draft.changeSummary, [lang]: value } } : draft,
    );
  }

  protected setVersionCode(value: string): void {
    this.editing.update(draft => (draft ? { ...draft, versionCode: value } : draft));
  }

  /**
   * Starts a new draft pre-filled with the ACTIVE version's text as a
   * starting point, so an admin publishing an update only has to edit what
   * changed instead of retyping every role in every locale from scratch.
   * Falls back to a blank draft when there is no ACTIVE version yet.
   */
  protected startCreate(): void {
    this.saveError.set(null);
    const active = this.activeVersion();
    this.editing.set(active ? draftCopyOf(active) : emptyDraft());
  }

  protected startEdit(version: AdminTermsVersion): void {
    this.saveError.set(null);
    this.editing.set(draftFrom(version));
  }

  protected cancelEdit(): void {
    this.editing.set(null);
  }

  protected saveDraft(): void {
    const draft = this.editing();
    if (!draft || this.saving()) return;
    // Only create needs it: edit keeps the version's own code via the {id} in the URL,
    // and the backend rejects it changing after the fact.
    if (!draft.id && !draft.versionCode.trim()) {
      this.saveError.set(this.i18n.t('admin.legalTerms.errors.versionCodeRequired'));
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    const body = { sections: draft.sections, changeSummary: draft.changeSummary };
    const request = draft.id
      ? this.adminTerms.update(draft.id, body)
      : this.adminTerms.create({ ...body, versionCode: draft.versionCode.trim() });
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.versionsResource.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(
          error instanceof ApiError && error.slug === 'validation'
            ? this.i18n.t('admin.legalTerms.errors.validation')
            : this.i18n.t('admin.legalTerms.errors.saveFailed'),
        );
      },
    });
  }

  protected startSchedule(version: AdminTermsVersion): void {
    this.scheduleError.set(null);
    this.schedulingId.set(version.id);
    this.effectiveFromInput.set(utcIsoToLocalInput(version.effectiveFrom));
    this.enforcementDateInput.set(utcIsoToLocalInput(version.enforcementDate));
  }

  protected cancelScheduleForm(): void {
    this.schedulingId.set(null);
  }

  protected confirmSchedule(): void {
    const id = this.schedulingId();
    const effectiveFrom = localInputToUtcIso(this.effectiveFromInput());
    if (!id || !effectiveFrom) return;
    const enforcementDate = localInputToUtcIso(this.enforcementDateInput());
    this.scheduleError.set(null);
    this.adminTerms.schedule(id, { effectiveFrom, enforcementDate }).subscribe({
      next: () => {
        this.schedulingId.set(null);
        this.versionsResource.reload();
      },
      error: (error: unknown) => {
        this.scheduleError.set(
          error instanceof ApiError
            ? error.message
            : this.i18n.t('admin.legalTerms.errors.scheduleFailed'),
        );
      },
    });
  }

  protected cancelSchedule(version: AdminTermsVersion): void {
    this.adminTerms.cancel(version.id).subscribe({
      next: () => this.versionsResource.reload(),
      error: () => undefined,
    });
  }

  protected requestDelete(version: AdminTermsVersion): void {
    this.deleteCandidate.set(version);
  }

  protected cancelDelete(): void {
    this.deleteCandidate.set(null);
  }

  protected confirmDelete(): void {
    const version = this.deleteCandidate();
    if (!version || this.deleting()) return;
    this.deleting.set(true);
    this.adminTerms.deleteDraft(version.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteCandidate.set(null);
        this.versionsResource.reload();
      },
      error: () => {
        this.deleting.set(false);
      },
    });
  }

  protected saveSettings(): void {
    const minDays = Number(this.settingsMinDays());
    if (!Number.isFinite(minDays) || minDays < 0 || this.settingsSaving()) return;
    this.settingsSaving.set(true);
    this.settingsError.set(null);
    // The backend requires fallbackLocale on every PATCH (it is not optional server-side,
    // even though this screen has no UI to change it yet) - resend the current one unchanged.
    this.adminTerms
      .updateSettings({ minDaysBetweenVersions: minDays, fallbackLocale: this.fallbackLocale() })
      .subscribe({
        next: () => {
          this.settingsSaving.set(false);
          this.settingsResource.reload();
        },
        error: () => {
          this.settingsSaving.set(false);
          this.settingsError.set(this.i18n.t('admin.legalTerms.errors.settingsFailed'));
        },
      });
  }
}
