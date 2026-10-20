import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelectOption,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import {
  I18nParams,
  I18nPort,
  LangCode,
  SUPPORTED_LANGS,
  TPipe,
} from '../../../../../../core/i18n';
import { Role } from '../../../../../../core/models/auth.model';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { AdminTermsService } from '../../data-access/admin-terms.service';
import { LocalePickerComponent } from '../../ui/locale-picker/locale-picker.component';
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

/**
 * Converts a `date` input value (`YYYY-MM-DD`, no time of day) to a UTC ISO instant
 * (that calendar day's UTC midnight - a plain date input never carries a timezone, and
 * a `date`-only string is itself parsed as UTC midnight, so no local/UTC conversion is
 * needed here, unlike `datetime-local`). A native date picker closes as soon as a day
 * is picked, unlike `datetime-local`'s, which stays open for the time-of-day step.
 */
function dateInputToUtcIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Formats a `Date` as the value a `date` input expects, using its UTC calendar day. */
function formatUtcDateInput(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Converts a UTC ISO instant to the value a `date` input expects, keeping the same calendar day. */
function utcIsoToDateInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : formatUtcDateInput(date);
}

/** `date` value for the current UTC day, shifted by `days` whole days (UTC calendar arithmetic). */
function dateInputDaysFromNow(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDateInput(date);
}

/**
 * `date` value for a UTC ISO instant, shifted by `days` whole days, rounded UP to the next
 * whole day whenever the instant itself isn't already UTC midnight. UTC calendar arithmetic
 * on purpose: reading it with the local calendar would land a day early west of UTC (in
 * UTC-3, `2026-10-01T00:00Z` is still Sep 30). The round-up on top of that covers the one
 * version whose `effectiveFrom` isn't admin-picked (and so isn't UTC midnight): the DEC-T08
 * seed, stamped with the exact migration instant. A version scheduled from this same picker
 * is always already UTC midnight, so the round-up is a no-op for every later reschedule -
 * this only ever trims a day off the one-time seed edge case, never off normal use.
 */
function dateInputDaysAfterIso(iso: string, days: number): string {
  const date = new Date(iso);
  const hadTimeOfDay =
    date.getUTCHours() !== 0 ||
    date.getUTCMinutes() !== 0 ||
    date.getUTCSeconds() !== 0 ||
    date.getUTCMilliseconds() !== 0;
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days + (hadTimeOfDay ? 1 : 0));
  return formatUtcDateInput(date);
}

/** A parsed semantic version (`major.minor.patch`). */
interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

/**
 * Parses a version code into `{major, minor, patch}`. Accepts the full `vX.Y.Z` form
 * (the "v" prefix is optional on input - the UI always supplies it) and, for backward
 * compatibility with versions created before this format existed, a bare `vN` as `N.0.0`.
 */
function parseSemVer(code: string): SemVer | null {
  const trimmed = code.trim();
  const full = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(trimmed);
  if (full) {
    return { major: Number(full[1]), minor: Number(full[2]), patch: Number(full[3]) };
  }
  const legacy = /^v?(\d+)$/i.exec(trimmed);
  return legacy ? { major: Number(legacy[1]), minor: 0, patch: 0 } : null;
}

/** Negative when `a` < `b`, positive when `a` > `b`, 0 when equal. */
function compareSemVer(a: SemVer, b: SemVer): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

function formatSemVer(v: SemVer): string {
  return `v${v.major}.${v.minor}.${v.patch}`;
}

/**
 * TyC admin panel (DEC-T07, ADMIN only — `manageTerms`). Create/edit a draft with every
 * role's text in every supported locale, schedule/cancel it (scenario 7c: only one
 * `SCHEDULED` at a time), delete a draft that never left `DRAFT`.
 */
@Component({
  selector: 'app-legal-terms-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericSegmented,

    GenericSkeleton,
    LocalePickerComponent,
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
  /** One locale for the whole editor - every field is read/edited in the same language at once. */
  protected readonly editingLocale = signal<LangCode>(this.fallbackLocale());
  /** Whether the change-summary disclosure is open; starts closed, like every role section. */
  protected readonly summaryOpen = signal(false);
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
  /**
   * Whether this version ever requires an explicit accept (`enforcementDate` set, from
   * `enforcementDateInput`) or is auto-accepted for everyone and only surfaces as a
   * notification (`enforcementDate = null`).
   */
  protected readonly requiresApproval = signal(false);
  /**
   * When `requiresApproval` is on, the date acceptance becomes mandatory - independent of
   * `effectiveFromInput` (DEC-T01's configurable grace period). Defaults to `effectiveFromInput`
   * (immediate blocking) but the admin can push it later.
   */
  protected readonly enforcementDateInput = signal('');
  /** The validated request, held while the admin confirms (or cancels) the warning. */
  protected readonly pendingSchedule = signal<{
    id: string;
    effectiveFrom: string;
    enforcementDate: string | null;
  } | null>(null);
  /** True once the form validated and the mass-notification warning is showing. */
  protected readonly scheduleConfirmPending = computed(() => this.pendingSchedule() !== null);
  /**
   * Whether the admin picked `enforcementDateInput` by hand. While it's still untouched it
   * follows `effectiveFromInput` (immediate blocking) instead of drifting out of range.
   */
  private readonly enforcementDateTouched = signal(false);
  protected readonly scheduling = signal(false);
  protected readonly scheduleError = signal<string | null>(null);
  protected readonly cancelScheduleCandidate = signal<AdminTermsVersion | null>(null);
  protected readonly cancellingSchedule = signal(false);
  protected readonly cancelScheduleError = signal<string | null>(null);

  /**
   * Earliest selectable `effectiveFrom`: tomorrow at the soonest, but never before the
   * cooldown (`legal_settings.minDaysBetweenVersions`) from the currently ACTIVE version's
   * own `effectiveFrom` has elapsed - the backend rejects anything earlier than that (DEC-T05)
   * with a 409, so picking it here keeps the date field itself from offering a doomed date.
   */
  protected effectiveFromMinInput(): string {
    const tomorrow = dateInputDaysFromNow(1);
    const active = this.activeVersion();
    if (!active?.effectiveFrom) return tomorrow;
    const cooldownDays = this.settingsResource.value()?.minDaysBetweenVersions ?? 0;
    const cooldownFloor = dateInputDaysAfterIso(active.effectiveFrom, cooldownDays);
    return cooldownFloor > tomorrow ? cooldownFloor : tomorrow;
  }

  /** Latest selectable `effectiveFrom`: 30 days from now. */
  protected effectiveFromMaxInput(): string {
    return dateInputDaysFromNow(30);
  }

  /** Earliest selectable `enforcementDate`: never before `effectiveFrom` (backend rejects it). */
  protected enforcementDateMinInput(): string {
    return this.effectiveFromInput() || this.effectiveFromMinInput();
  }

  /** Latest selectable `enforcementDate`: a generous 90-day grace window past `effectiveFrom`. */
  protected enforcementDateMaxInput(): string {
    const effectiveFrom = this.effectiveFromInput();
    return effectiveFrom ? dateInputDaysAfterIso(effectiveFrom, 90) : this.effectiveFromMaxInput();
  }

  /**
   * Toggling the checkbox on seeds `enforcementDateInput` with `effectiveFromInput` (immediate
   * blocking) when it's still empty, so the date field never opens blank.
   */
  protected setRequiresApproval(checked: boolean): void {
    this.requiresApproval.set(checked);
    if (checked && !this.enforcementDateInput()) {
      this.enforcementDateInput.set(this.effectiveFromInput());
    }
  }

  /**
   * Keeps the deadline coherent when `effectiveFrom` moves after the checkbox was ticked: an
   * untouched (or now out-of-range) deadline follows the new date, so the admin never gets a
   * "deadline earlier than the active date" error on a field they never edited, nor a grace
   * period nobody chose.
   */
  protected setEffectiveFrom(value: string): void {
    this.effectiveFromInput.set(value);
    if (!this.requiresApproval()) return;
    const current = this.enforcementDateInput();
    const outOfRange =
      !!current &&
      !!value &&
      (current < this.enforcementDateMinInput() || current > this.enforcementDateMaxInput());
    if (!current || !this.enforcementDateTouched() || outOfRange) {
      this.enforcementDateInput.set(value);
      this.enforcementDateTouched.set(false);
    }
  }

  protected setEnforcementDate(value: string): void {
    this.enforcementDateInput.set(value);
    this.enforcementDateTouched.set(true);
  }

  /** The configured cooldown (DEC-T05), to spell it out in the date field's hint. */
  protected readonly cooldownDays = computed(
    () => this.settingsResource.value()?.minDaysBetweenVersions ?? 0,
  );

  /** Highest semantic version among every version ever created (`v0.0.0` when none parse). */
  private readonly maxSemVer = computed<SemVer>(() =>
    this.versions().reduce<SemVer>(
      (max, version) => {
        const parsed = version.versionCode ? parseSemVer(version.versionCode) : null;
        return parsed && compareSemVer(parsed, max) > 0 ? parsed : max;
      },
      { major: 0, minor: 0, patch: 0 },
    ),
  );

  /** Suggested next code: the current max with its patch bumped by one. Always editable by hand. */
  protected readonly suggestedVersionCode = computed(() => {
    const max = this.maxSemVer();
    return formatSemVer({ ...max, patch: max.patch + 1 });
  });

  protected readonly deleteCandidate = signal<AdminTermsVersion | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** The published version currently open in the "read full text" modal, or none. */
  protected readonly readingVersion = signal<AdminTermsVersion | null>(null);
  protected readonly readingRole = signal<Role>('STUDENT');
  protected readonly readingLocale = signal<LangCode>(this.fallbackLocale());

  /**
   * `true` when `version`'s code is not strictly greater than the currently ACTIVE one -
   * scheduling it would move the platform backwards. A draft can go stale this way even
   * though its own code was valid when created: a *different* draft may have been
   * scheduled and activated since, moving the active version past it.
   */
  protected isRegressiveVersion(version: AdminTermsVersion): boolean {
    const active = this.activeVersion();
    if (!active?.versionCode || !version.versionCode) return false;
    const activeParsed = parseSemVer(active.versionCode);
    const candidateParsed = parseSemVer(version.versionCode);
    if (!activeParsed || !candidateParsed) return false;
    return compareSemVer(candidateParsed, activeParsed) <= 0;
  }

  /** Role sections the admin has open; every section starts closed, consistently. */
  protected readonly openSections = signal<ReadonlySet<Role>>(new Set<Role>());

  protected isSectionOpen(role: Role): boolean {
    return this.openSections().has(role);
  }

  protected setSectionOpen(role: Role, open: boolean): void {
    this.openSections.update(current => {
      const next = new Set(current);
      if (open) {
        next.add(role);
      } else {
        next.delete(role);
      }
      return next;
    });
  }

  /** Same idea as {@link sectionSummary}, for the change-summary field. */
  protected changeSummarySummary(): string {
    this.i18n.lang();
    const lang = this.editingLocale();
    if (lang !== this.fallbackLocale() && !this.editing()?.changeSummary[lang]?.trim()) {
      return this.i18n.t('admin.legalTerms.sectionSummaryMissing');
    }
    const length = this.summaryValue().trim().length;
    return length > 0
      ? this.i18n.t('admin.legalTerms.sectionSummaryChars', { count: length })
      : this.i18n.t('admin.legalTerms.sectionSummaryEmpty');
  }

  /** One line per role, shown while its section is closed. */
  protected sectionSummary(role: Role): string {
    this.i18n.lang();
    const lang = this.editingLocale();
    if (this.sectionMissing(role, lang)) {
      return this.i18n.t('admin.legalTerms.sectionSummaryMissing');
    }
    const length = this.sectionValue(role).trim().length;
    return length > 0
      ? this.i18n.t('admin.legalTerms.sectionSummaryChars', { count: length })
      : this.i18n.t('admin.legalTerms.sectionSummaryEmpty');
  }

  protected roleLabel(role: Role): string {
    this.i18n.lang();
    return this.i18n.t(`navbar.roles.${role}`);
  }

  /** The platform's names for some locales, joined for a sentence ("INGLÉS, ESPAÑOL"). */
  protected localeNames(langs: readonly LangCode[]): string {
    return langs.map(lang => this.i18n.t(`navbar.languages.${lang}`)).join(', ');
  }

  /**
   * One option per supported locale (DEC-T16: may grow beyond `es`/`en` without a UI change),
   * named like the platform's own language switcher ("ESPAÑOL" / "INGLÉS").
   */
  protected localeSelectOptions(): GenericSelectOption[] {
    return SUPPORTED_LANGS.map(lang => ({
      value: lang,
      label: this.i18n.t(`navbar.languages.${lang}`),
    }));
  }

  /** One tab per role - a fixed, closed set, unlike locales, so a segmented control fits it. */
  protected roleSegmentOptions(): GenericSegmentedOption[] {
    return ROLES.map(role => ({ value: role, label: this.roleLabel(role) }));
  }

  /** True when a locale other than the fallback is missing this role's text (shows the fallback instead of nothing). */
  protected sectionMissing(role: Role, lang: LangCode): boolean {
    return lang !== this.fallbackLocale() && !this.editing()?.sections[role][lang]?.trim();
  }

  protected setEditingLocale(lang: string): void {
    this.editingLocale.set(lang as LangCode);
  }

  protected sectionValue(role: Role): string {
    const lang = this.editingLocale();
    return this.editing()?.sections[role][lang] ?? '';
  }

  protected setSectionValue(role: Role, value: string): void {
    const lang = this.editingLocale();
    this.editing.update(draft => {
      if (!draft) return draft;
      return {
        ...draft,
        sections: { ...draft.sections, [role]: { ...draft.sections[role], [lang]: value } },
      };
    });
  }

  /** The list row's summary in the navbar's current language, falling back when missing. */
  protected viewSummary(version: AdminTermsVersion): string {
    const lang = this.i18n.lang();
    return version.changeSummary[lang] ?? version.changeSummary[this.fallbackLocale()] ?? '';
  }

  /** Opens the "read full text" modal for a published version, in the navbar's current language. */
  protected openReading(version: AdminTermsVersion): void {
    this.readingRole.set('STUDENT');
    this.readingLocale.set(this.i18n.lang());
    this.readingVersion.set(version);
  }

  protected closeReading(): void {
    this.readingVersion.set(null);
  }

  protected setReadingRole(role: string): void {
    this.readingRole.set(role as Role);
  }

  protected setReadingLocale(lang: string): void {
    this.readingLocale.set(lang as LangCode);
  }

  /** What the scrolling page holds, for the screen reader: the version and the role being read. */
  protected readingRegionLabel(): string {
    this.i18n.lang();
    const version = this.readingVersion();
    return this.i18n.t('admin.legalTerms.readingRegion', {
      version: version?.versionCode ?? version?.id ?? '',
      role: this.roleLabel(this.readingRole()),
    });
  }

  /** The reading modal's change summary, falling back to the fallback locale when missing. */
  protected readingSummary(): string {
    const version = this.readingVersion();
    if (!version) return '';
    return (
      version.changeSummary[this.readingLocale()] ??
      version.changeSummary[this.fallbackLocale()] ??
      ''
    );
  }

  /** The reading modal's section text for the selected role, falling back when missing. */
  protected readingText(): string {
    const version = this.readingVersion();
    if (!version) return '';
    const section = version.sections[this.readingRole()];
    return section?.[this.readingLocale()] ?? section?.[this.fallbackLocale()] ?? '';
  }

  protected summaryValue(): string {
    return this.editing()?.changeSummary[this.editingLocale()] ?? '';
  }

  protected setSummaryValue(value: string): void {
    const lang = this.editingLocale();
    this.editing.update(draft =>
      draft ? { ...draft, changeSummary: { ...draft.changeSummary, [lang]: value } } : draft,
    );
  }

  /** The editable `X.Y.Z` portion the admin types; the `v` prefix is fixed and shown separately. */
  protected versionCodeSuffix(): string {
    const code = this.editing()?.versionCode ?? '';
    return code.replace(/^v/i, '');
  }

  /** Strips a leading `v`/`V` the admin may paste (version codes elsewhere are shown with it). */
  protected setVersionCodeSuffix(value: string): void {
    const suffix = value.replace(/^v/i, '');
    this.editing.update(draft => (draft ? { ...draft, versionCode: `v${suffix}` } : draft));
  }

  /**
   * `null` when `code` is fine to create with; otherwise the i18n key (plus any interpolation
   * params) of the error to show. Three checks, in order: well-formed `X.Y.Z`, strictly greater
   * than the current max (DEC: never equal or regressive), and the major number doesn't skip
   * ahead past the next one still available (DEC: e.g. v1.x.x -> v3.x.x is not allowed, but
   * v1.x.x -> v2.x.x, or any same-major minor/patch bump, is).
   */
  private versionCodeError(code: string): { key: string; params?: I18nParams } | null {
    const parsed = parseSemVer(code);
    if (!parsed) {
      return { key: 'admin.legalTerms.errors.versionCodeInvalidFormat' };
    }
    const max = this.maxSemVer();
    if (compareSemVer(parsed, max) <= 0) {
      return { key: 'admin.legalTerms.errors.versionCodeRegressive' };
    }
    if (parsed.major > max.major + 1) {
      return {
        key: 'admin.legalTerms.errors.versionCodeMajorSkip',
        params: { nextMajor: max.major + 1 },
      };
    }
    return null;
  }

  /**
   * Starts a new draft pre-filled with the ACTIVE version's text as a
   * starting point, so an admin publishing an update only has to edit what
   * changed instead of retyping every role in every locale from scratch.
   * Falls back to a blank draft when there is no ACTIVE version yet.
   */
  protected startCreate(): void {
    this.saveError.set(null);
    this.resetEditorLocales();
    const active = this.activeVersion();
    const draft = active ? draftCopyOf(active) : emptyDraft();
    this.editing.set({ ...draft, versionCode: this.suggestedVersionCode() });
  }

  protected startEdit(version: AdminTermsVersion): void {
    this.saveError.set(null);
    this.resetEditorLocales();
    this.editing.set(draftFrom(version));
  }

  /**
   * Opens the editor on the backend's fallback locale, every section collapsed. Done here
   * rather than in the field initializers: those run before `settingsResource` loads, so they
   * would always pick the `'es'` default - and state left over while editing one draft
   * shouldn't carry over to the next one either.
   */
  private resetEditorLocales(): void {
    this.editingLocale.set(this.fallbackLocale());
    this.summaryOpen.set(false);
    this.openSections.set(new Set<Role>());
  }

  protected cancelEdit(): void {
    this.editing.set(null);
  }

  protected saveDraft(): void {
    const draft = this.editing();
    if (!draft || this.saving()) return;
    // Only create needs it: edit keeps the version's own code via the {id} in the URL,
    // and the backend rejects it changing after the fact.
    if (!draft.id) {
      const error = this.versionCodeError(draft.versionCode);
      if (error) {
        this.saveError.set(this.i18n.t(error.key, error.params));
        return;
      }
    }
    this.saving.set(true);
    this.saveError.set(null);
    const body = { sections: draft.sections, changeSummary: draft.changeSummary };
    const request: Observable<unknown> = draft.id
      ? this.adminTerms.update(draft.id, body)
      : this.adminTerms.create({ ...body, versionCode: draft.versionCode });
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
    this.effectiveFromInput.set(utcIsoToDateInput(version.effectiveFrom));
    // `!= null`: a DRAFT may come back with `enforcementDate` omitted rather than `null`, and
    // that must not open the toggle on "requires approval" (it would block every user).
    this.requiresApproval.set(version.enforcementDate != null);
    this.enforcementDateInput.set(
      utcIsoToDateInput(version.enforcementDate) || this.effectiveFromInput(),
    );
    this.enforcementDateTouched.set(false);
  }

  protected cancelScheduleForm(): void {
    this.schedulingId.set(null);
    this.requiresApproval.set(false);
    this.enforcementDateInput.set('');
    this.enforcementDateTouched.set(false);
    this.pendingSchedule.set(null);
  }

  /**
   * Validates the form and, once it's valid, holds off on the actual POST until
   * {@link confirmScheduleNotify} - scheduling now fires `TERMS_VERSION_SCHEDULED`
   * (DEC-T22 in tpi-users), which notifies every active user, so it needs its own
   * explicit confirmation step instead of submitting the instant this form is valid.
   */
  protected requestSchedule(): void {
    const id = this.schedulingId();
    const effectiveFrom = dateInputToUtcIso(this.effectiveFromInput());
    // A second click while the first POST is in flight would get a 409 (only one SCHEDULED at
    // a time) and show it over a schedule that actually went through.
    if (!id || !effectiveFrom || this.scheduling()) return;

    // Re-checks isRegressiveVersion() here too: the "Programar" button is disabled for a
    // stale draft, but the active version could change between opening this modal and
    // confirming it (another admin schedules/activates something in the meantime).
    const draft = this.versions().find(version => version.id === id);
    if (draft && this.isRegressiveVersion(draft)) {
      this.scheduleError.set(
        this.i18n.t('admin.legalTerms.errors.versionRegressiveSchedule', {
          active: this.activeVersion()?.versionCode ?? '',
        }),
      );
      return;
    }

    // Guards the picker's own min/max in case a typed value bypassed them.
    const input = this.effectiveFromInput();
    if (input < this.effectiveFromMinInput() || input > this.effectiveFromMaxInput()) {
      this.scheduleError.set(this.i18n.t('admin.legalTerms.errors.effectiveFromOutOfRange'));
      return;
    }

    // Needs explicit accept by enforcementDate, or auto-accepted for everyone with just a
    // notice. enforcementDate is independent from effectiveFrom (DEC-T01's configurable
    // grace period) - the admin picks it via enforcementDateInput, defaulting to
    // effectiveFrom (immediate blocking) but freely pushable later.
    let enforcementDate: string | null = null;
    if (this.requiresApproval()) {
      // Guards the picker's own min/max too, same as effectiveFromInput above: below the
      // min (< effectiveFrom) gets the specific message, above the max (or unparseable)
      // gets the generic one, same split effectiveFromInput's own check doesn't need
      // because it only has one message either way. An empty field is an error of its own:
      // falling back to effectiveFrom would silently turn a cleared deadline into immediate
      // blocking (plus a mass notification).
      const enforcementInput = this.enforcementDateInput();
      if (!enforcementInput) {
        this.scheduleError.set(this.i18n.t('admin.legalTerms.errors.enforcementDateRequired'));
        return;
      }
      if (enforcementInput < this.enforcementDateMinInput()) {
        this.scheduleError.set(
          this.i18n.t('admin.legalTerms.errors.enforcementDateBeforeEffectiveFrom'),
        );
        return;
      }
      enforcementDate = dateInputToUtcIso(enforcementInput);
      if (!enforcementDate || enforcementInput > this.enforcementDateMaxInput()) {
        this.scheduleError.set(this.i18n.t('admin.legalTerms.errors.enforcementDateOutOfRange'));
        return;
      }
    }
    this.scheduleError.set(null);
    this.pendingSchedule.set({ id, effectiveFrom, enforcementDate });
  }

  protected cancelScheduleConfirm(): void {
    this.pendingSchedule.set(null);
  }

  /** Actually submits the schedule, once the admin confirmed the mass-notification warning. */
  protected confirmScheduleNotify(): void {
    const pending = this.pendingSchedule();
    // A second click while the first POST is in flight would get a 409 (only one SCHEDULED at
    // a time) and show it over a schedule that actually went through.
    if (!pending || this.scheduling()) return;
    this.scheduleError.set(null);
    this.scheduling.set(true);
    this.adminTerms
      .schedule(pending.id, {
        effectiveFrom: pending.effectiveFrom,
        enforcementDate: pending.enforcementDate,
      })
      .subscribe({
        next: () => {
          this.scheduling.set(false);
          this.pendingSchedule.set(null);
          this.schedulingId.set(null);
          this.versionsResource.reload();
        },
        error: (error: unknown) => {
          this.scheduling.set(false);
          // Goes back to the form (not the confirm step) so the error shows next to the
          // fields it's about, same as every other validation error in this form. Dropping
          // pendingSchedule also keeps a stray confirmScheduleNotify() from resubmitting it.
          this.pendingSchedule.set(null);
          this.scheduleError.set(
            error instanceof ApiError
              ? error.message
              : this.i18n.t('admin.legalTerms.errors.scheduleFailed'),
          );
        },
      });
  }

  protected requestCancelSchedule(version: AdminTermsVersion): void {
    this.cancelScheduleError.set(null);
    this.cancelScheduleCandidate.set(version);
  }

  protected cancelCancelSchedule(): void {
    this.cancelScheduleCandidate.set(null);
  }

  protected confirmCancelSchedule(): void {
    const version = this.cancelScheduleCandidate();
    if (!version || this.cancellingSchedule()) return;
    this.cancellingSchedule.set(true);
    this.cancelScheduleError.set(null);
    this.adminTerms.cancel(version.id).subscribe({
      next: () => {
        this.cancellingSchedule.set(false);
        this.cancelScheduleCandidate.set(null);
        this.versionsResource.reload();
      },
      // E.g. a 409 because the version went ACTIVE in the meantime: without this the admin
      // would believe the schedule was cancelled.
      error: (error: unknown) => {
        this.cancellingSchedule.set(false);
        this.cancelScheduleError.set(
          error instanceof ApiError
            ? error.message
            : this.i18n.t('admin.legalTerms.errors.cancelScheduleFailed'),
        );
      },
    });
  }

  protected requestDelete(version: AdminTermsVersion): void {
    this.deleteError.set(null);
    this.deleteCandidate.set(version);
  }

  protected cancelDelete(): void {
    this.deleteCandidate.set(null);
  }

  protected confirmDelete(): void {
    const version = this.deleteCandidate();
    if (!version || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.adminTerms.deleteDraft(version.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteCandidate.set(null);
        this.versionsResource.reload();
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(
          error instanceof ApiError
            ? error.message
            : this.i18n.t('admin.legalTerms.errors.deleteFailed'),
        );
      },
    });
  }
}
