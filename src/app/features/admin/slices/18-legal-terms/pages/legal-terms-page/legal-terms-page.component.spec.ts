import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { elementOf, textOf } from '../../../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  AdminTermsVersion,
  emptySections,
  LegalSettings,
} from '../../data-access/admin-terms.model';
import { AdminTermsService } from '../../data-access/admin-terms.service';
import { LegalTermsPageComponent } from './legal-terms-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: ReturnType<typeof vi.fn>;
}

function fakeResource<T>(value: T | undefined): FakeResource<T> {
  return {
    value: () => value,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn(() => true),
  };
}

/** A `date` value (`YYYY-MM-DD`) `days` from right now, formatted like the component's own helper. */
function inputDaysFromNow(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * Same as `inputDaysFromNow`, but on the UTC calendar - how `effectiveFrom` is stored and
 * sent - rounded up a day whenever `iso` isn't already UTC midnight, mirroring the
 * production rounding for the one version whose `effectiveFrom` isn't admin-picked.
 */
function utcInputDaysAfter(iso: string, days: number): string {
  const date = new Date(iso);
  const hadTimeOfDay =
    date.getUTCHours() !== 0 ||
    date.getUTCMinutes() !== 0 ||
    date.getUTCSeconds() !== 0 ||
    date.getUTCMilliseconds() !== 0;
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days + (hadTimeOfDay ? 1 : 0));
  return date.toISOString().slice(0, 10);
}

const DRAFT: AdminTermsVersion = {
  id: 'd1',
  versionCode: 'v2',
  status: 'DRAFT',
  sections: emptySections(),
  changeSummary: { es: 'Resumen borrador' },
  effectiveFrom: null,
  enforcementDate: null,
};

const ACTIVE: AdminTermsVersion = {
  id: 'a1',
  versionCode: 'v1',
  status: 'ACTIVE',
  sections: {
    ...emptySections(),
    STUDENT: { es: 'Texto vigente para estudiantes' },
  },
  changeSummary: { es: 'Resumen vigente' },
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: null,
};

const SCHEDULED: AdminTermsVersion = {
  id: 's1',
  versionCode: 'v9',
  status: 'SCHEDULED',
  sections: emptySections(),
  changeSummary: { es: 'Resumen programado' },
  effectiveFrom: '2026-04-01T00:00:00Z',
  enforcementDate: null,
};

function fakeAdminTermsService(
  versions: AdminTermsVersion[],
  settings: LegalSettings = { minDaysBetweenVersions: 15, fallbackLocale: 'es' },
): { service: AdminTermsService; versionsResource: FakeResource<AdminTermsVersion[]> } {
  const versionsResource = fakeResource(versions);
  const settingsResource = fakeResource(settings);
  const service = {
    versionsResource: (): HttpResourceRef<AdminTermsVersion[] | undefined> =>
      versionsResource as unknown as HttpResourceRef<AdminTermsVersion[] | undefined>,
    settingsResource: (): HttpResourceRef<LegalSettings | undefined> =>
      settingsResource as unknown as HttpResourceRef<LegalSettings | undefined>,
    // create/update/schedule/cancel mirror the real endpoints' actual (mostly empty) bodies
    // (201 with just { id }, and three 204/200-with-no-body replies) - saveDraft()/etc. never
    // read these values, only their next/error lifecycle, same as the real service.
    create: vi.fn(() => of({ id: 'new1' })),
    update: vi.fn(() => of(undefined)),
    schedule: vi.fn(() => of(undefined)),
    cancel: vi.fn(() => of(undefined)),
    deleteDraft: vi.fn(() => of(undefined)),
    updateSettings: vi.fn(() => of(settings)),
  } as unknown as AdminTermsService;
  return { service, versionsResource };
}

async function createFixture(
  versions: AdminTermsVersion[],
  settings?: LegalSettings,
): Promise<{
  fixture: ComponentFixture<LegalTermsPageComponent>;
  service: AdminTermsService;
}> {
  const { service } = fakeAdminTermsService(versions, settings);
  await TestBed.configureTestingModule({
    imports: [LegalTermsPageComponent],
    providers: [provideFakeI18n(), { provide: AdminTermsService, useValue: service }],
  }).compileComponents();
  const fixture = TestBed.createComponent(LegalTermsPageComponent);
  fixture.detectChanges();
  return { fixture, service };
}

function findButton(
  fixture: ComponentFixture<unknown>,
  text: string,
): HTMLButtonElement | undefined {
  return Array.from(elementOf(fixture).querySelectorAll('button')).find(
    button => button.textContent?.trim() === text,
  );
}

describe('LegalTermsPageComponent', () => {
  it('shows an empty state when there are no drafts', async () => {
    const { fixture } = await createFixture([]);
    expect(elementOf(fixture).querySelectorAll('generic-empty-state').length).toBeGreaterThan(0);
  });

  it("shows a draft's version code in the list, same as a published version", async () => {
    const { fixture } = await createFixture([DRAFT]);
    const draftRow = elementOf(fixture).querySelector('.version-row');
    expect(draftRow?.querySelector('.version-code')?.textContent?.trim()).toBe('v2');
  });

  it('shows the scheduled version and blocks scheduling another draft (scenario 7c)', async () => {
    const { fixture } = await createFixture([DRAFT, SCHEDULED]);
    expect(textOf(fixture)).toContain('Resumen programado');

    const scheduleButton = findButton(fixture, 'admin.legalTerms.schedule');
    expect(scheduleButton?.disabled).toBe(true);
  });

  it('opens the editor and warns about locales missing content', async () => {
    const { fixture } = await createFixture([DRAFT]);
    findButton(fixture, 'admin.legalTerms.edit')?.click();
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('generic-textarea')).toBeTruthy();
    expect(textOf(fixture)).toContain('admin.legalTerms.missingLocales');
  });

  it('saves an existing draft through update()', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    findButton(fixture, 'admin.legalTerms.edit')?.click();
    fixture.detectChanges();

    findButton(fixture, 'admin.legalTerms.save')?.click();
    fixture.detectChanges();

    expect(service.update).toHaveBeenCalledWith('d1', expect.any(Object));
  });

  it('shows a save error without closing the editor when saving fails', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    (service.update as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => new Error('down')),
    );
    findButton(fixture, 'admin.legalTerms.edit')?.click();
    fixture.detectChanges();
    findButton(fixture, 'admin.legalTerms.save')?.click();
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('generic-textarea')).toBeTruthy();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.saveFailed');
  });

  it('pre-fills "new version" with the ACTIVE version text instead of starting blank', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    findButton(fixture, 'admin.legalTerms.newDraft')?.click();
    fixture.detectChanges();

    interface EditingDraft {
      id: string | null;
      changeSummary: Record<string, string>;
      sections: Record<string, Record<string, string>>;
    }
    const draft = (
      fixture.componentInstance as unknown as { editing: () => EditingDraft | null }
    ).editing();
    expect(draft?.id).toBeNull();
    expect(draft?.changeSummary['es']).toBe('Resumen vigente');
    expect(draft?.sections['STUDENT']['es']).toBe('Texto vigente para estudiantes');
  });

  it('has no redundant locale selector on the list screen (the navbar already has one)', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    expect(elementOf(fixture).querySelector('generic-select')).toBeNull();
  });

  it('opens a "read full text" modal for a published version, with role and locale controls', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    findButton(fixture, 'admin.legalTerms.view')?.click();
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Texto vigente para estudiantes');
    expect(elementOf(fixture).querySelector('generic-segmented')).toBeTruthy();
    expect(elementOf(fixture).querySelector('generic-select')).toBeTruthy();
  });

  it("names the locales like the platform's language switcher, not by their codes", async () => {
    const { fixture } = await createFixture([ACTIVE]);
    const instance = fixture.componentInstance as unknown as {
      localeSelectOptions: () => { value: string; label: string }[];
    };

    expect(instance.localeSelectOptions().map(option => option.label)).toEqual([
      'navbar.languages.es',
      'navbar.languages.en',
    ]);
  });

  it('names the scrolling reading page after the version and the role being read', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    findButton(fixture, 'admin.legalTerms.view')?.click();
    fixture.detectChanges();

    const label = elementOf(fixture).querySelector('.reading-page')?.getAttribute('aria-label');
    expect(label).toContain('admin.legalTerms.readingRegion');
  });

  it('uses the same language picker in the reading dialog and in the editor', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    findButton(fixture, 'admin.legalTerms.view')?.click();
    fixture.detectChanges();

    expect(elementOf(fixture).querySelectorAll('app-locale-picker').length).toBe(1);
  });

  it('reads the change summary and the role text as one scrolling page, not two sections', async () => {
    const { fixture } = await createFixture([ACTIVE]);
    findButton(fixture, 'admin.legalTerms.view')?.click();
    fixture.detectChanges();

    const page = elementOf(fixture).querySelector('.reading-page');
    expect(page).toBeTruthy();
    expect(page?.querySelector('.reading-summary')).toBeTruthy();
    expect(page?.querySelector('.reading-text')?.textContent).toContain(
      'Texto vigente para estudiantes',
    );
    // The text no longer scrolls on its own inside the page.
    expect(elementOf(fixture).querySelectorAll('.reading-text, .reading-page').length).toBe(2);
  });

  it('pre-fills a patch-bumped semver code on "new version", editable by hand', async () => {
    const { fixture, service } = await createFixture([ACTIVE]);
    const instance = fixture.componentInstance as unknown as {
      startCreate: () => void;
      setVersionCodeSuffix: (value: string) => void;
      saveDraft: () => void;
      editing: () => { versionCode: string } | null;
    };
    instance.startCreate();

    // ACTIVE is "v1" (legacy format, read as 1.0.0): the suggestion bumps its patch.
    expect(instance.editing()?.versionCode).toBe('v1.0.1');

    instance.setVersionCodeSuffix('2.0.0');
    expect(instance.editing()?.versionCode).toBe('v2.0.0');

    instance.saveDraft();
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ versionCode: 'v2.0.0' }));
  });

  it('validates the typed semver: format, strictly-greater, and no skipping a major number', async () => {
    const { fixture, service } = await createFixture([ACTIVE]);
    const instance = fixture.componentInstance as unknown as {
      startCreate: () => void;
      setVersionCodeSuffix: (value: string) => void;
      saveDraft: () => void;
    };
    instance.startCreate();

    instance.setVersionCodeSuffix('not-a-version');
    instance.saveDraft();
    fixture.detectChanges();
    expect(service.create).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.versionCodeInvalidFormat');

    // ACTIVE is "1.0.0": equal or lower is regressive.
    instance.setVersionCodeSuffix('1.0.0');
    instance.saveDraft();
    fixture.detectChanges();
    expect(service.create).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.versionCodeRegressive');

    // Jumping from major 1 straight to major 3 skips major 2.
    instance.setVersionCodeSuffix('3.0.0');
    instance.saveDraft();
    fixture.detectChanges();
    expect(service.create).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.versionCodeMajorSkip');

    // A same-major minor/patch bump never counts as a skip.
    instance.setVersionCodeSuffix('1.1.1');
    instance.saveDraft();
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ versionCode: 'v1.1.1' }));
  });

  it('schedules with enforcementDate = effectiveFrom when approval is required', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      setEffectiveFrom: (value: string) => void;
      setRequiresApproval: (checked: boolean) => void;
      requestSchedule: () => void;
      confirmScheduleNotify: () => void;
    };
    instance.startSchedule(DRAFT);
    const input = inputDaysFromNow(5);
    instance.setEffectiveFrom(input);
    instance.setRequiresApproval(true);
    // Validating opens the mass-notification confirmation; the POST only fires once
    // that's accepted too (DEC-T22: scheduling now notifies every active user).
    instance.requestSchedule();
    instance.confirmScheduleNotify();

    const effectiveFrom = new Date(input).toISOString();
    expect(service.schedule).toHaveBeenCalledWith('d1', {
      effectiveFrom,
      enforcementDate: effectiveFrom,
    });
  });

  it('schedules with no enforcement date (auto-approved) when approval is not required', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromInput: { set: (value: string) => void };
      requestSchedule: () => void;
      confirmScheduleNotify: () => void;
    };
    instance.startSchedule(DRAFT);
    const input = inputDaysFromNow(5);
    instance.effectiveFromInput.set(input);
    instance.requestSchedule();
    instance.confirmScheduleNotify();

    expect(service.schedule).toHaveBeenCalledWith('d1', {
      effectiveFrom: new Date(input).toISOString(),
      enforcementDate: null,
    });
  });

  it('requires a separate confirmation before actually scheduling (mass notification warning)', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromInput: { set: (value: string) => void };
      requestSchedule: () => void;
      scheduleConfirmPending: () => boolean;
    };
    instance.startSchedule(DRAFT);
    instance.effectiveFromInput.set(inputDaysFromNow(5));
    instance.requestSchedule();
    fixture.detectChanges();

    // Validated, but not yet submitted: the warning is up, nothing hit the service.
    expect(instance.scheduleConfirmPending()).toBe(true);
    expect(service.schedule).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.scheduleConfirmText');
  });

  /** The bits of the component the deadline/confirm tests below poke at. */
  interface ScheduleInstance {
    startSchedule: (version: AdminTermsVersion) => void;
    setEffectiveFrom: (value: string) => void;
    setRequiresApproval: (checked: boolean) => void;
    setEnforcementDate: (value: string) => void;
    enforcementDateInput: () => string;
    requestSchedule: () => void;
    cancelScheduleConfirm: () => void;
    confirmScheduleNotify: () => void;
    scheduleConfirmPending: () => boolean;
    scheduleError: () => string | null;
    pendingSchedule: () => unknown;
  }

  it('makes an untouched deadline follow effectiveFrom edits made after ticking "requires approval"', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));
    instance.setRequiresApproval(true);
    const later = inputDaysFromNow(10);
    instance.setEffectiveFrom(later);

    expect(instance.enforcementDateInput()).toBe(later);
    instance.requestSchedule();
    expect(instance.scheduleError()).toBeNull();
    instance.confirmScheduleNotify();
    expect(service.schedule).toHaveBeenCalledWith('d1', {
      effectiveFrom: new Date(later).toISOString(),
      enforcementDate: new Date(later).toISOString(),
    });
  });

  it('seeds the deadline when effectiveFrom is only filled in after ticking "requires approval"', async () => {
    const { fixture } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setRequiresApproval(true);
    expect(instance.enforcementDateInput()).toBe('');

    const input = inputDaysFromNow(5);
    instance.setEffectiveFrom(input);
    expect(instance.enforcementDateInput()).toBe(input);
  });

  it('keeps a deadline the admin picked by hand when effectiveFrom moves within its range', async () => {
    const { fixture } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));
    instance.setRequiresApproval(true);
    const picked = inputDaysFromNow(20);
    instance.setEnforcementDate(picked);
    instance.setEffectiveFrom(inputDaysFromNow(10));

    expect(instance.enforcementDateInput()).toBe(picked);
  });

  it('pulls a hand-picked deadline along when effectiveFrom moves past it', async () => {
    const { fixture } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));
    instance.setRequiresApproval(true);
    instance.setEnforcementDate(inputDaysFromNow(7));
    const later = inputDaysFromNow(12);
    instance.setEffectiveFrom(later);

    expect(instance.enforcementDateInput()).toBe(later);
  });

  it('asks for the deadline instead of silently using effectiveFrom when the field is cleared', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));
    instance.setRequiresApproval(true);
    instance.setEnforcementDate('');
    instance.requestSchedule();

    expect(instance.scheduleError()).toBe('admin.legalTerms.errors.enforcementDateRequired');
    expect(instance.scheduleConfirmPending()).toBe(false);
    expect(service.schedule).not.toHaveBeenCalled();
  });

  it('rejects a deadline beyond the 90-day grace window', async () => {
    const { fixture } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));
    instance.setRequiresApproval(true);
    instance.setEnforcementDate(inputDaysFromNow(5 + 91));
    instance.requestSchedule();

    expect(instance.scheduleError()).toBe('admin.legalTerms.errors.enforcementDateOutOfRange');
    expect(instance.scheduleConfirmPending()).toBe(false);
  });

  it('drops the pending request when the confirmation is cancelled or the POST fails', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as ScheduleInstance;
    instance.startSchedule(DRAFT);
    instance.setEffectiveFrom(inputDaysFromNow(5));

    instance.requestSchedule();
    expect(instance.scheduleConfirmPending()).toBe(true);
    instance.cancelScheduleConfirm();
    expect(instance.scheduleConfirmPending()).toBe(false);
    expect(instance.pendingSchedule()).toBeNull();

    (service.schedule as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => new Error('down')),
    );
    instance.requestSchedule();
    instance.confirmScheduleNotify();
    expect(instance.scheduleConfirmPending()).toBe(false);
    expect(instance.pendingSchedule()).toBeNull();
    expect(instance.scheduleError()).toBe('admin.legalTerms.errors.scheduleFailed');

    // A stray second confirm can't resubmit the stale dates.
    instance.confirmScheduleNotify();
    expect(service.schedule).toHaveBeenCalledTimes(1);
  });

  it('blocks scheduling a draft whose code is not higher than the active version', async () => {
    // A draft can go stale even though its own code was valid when created: a different
    // draft (v1.0.3) was scheduled and activated in the meantime, moving the active
    // version past this one (v1.0.2) - scheduling it now would be a regression.
    const activeHigh: AdminTermsVersion = { ...ACTIVE, id: 'a2', versionCode: 'v1.0.3' };
    const staleDraft: AdminTermsVersion = { ...DRAFT, id: 'd2', versionCode: 'v1.0.2' };
    const { fixture, service } = await createFixture([activeHigh, staleDraft]);

    const row = Array.from(elementOf(fixture).querySelectorAll('.version-row')).find(r =>
      r.textContent?.includes('v1.0.2'),
    );
    const scheduleButton = Array.from(row?.querySelectorAll('button') ?? []).find(
      b => b.textContent?.trim() === 'admin.legalTerms.schedule',
    );
    expect(scheduleButton?.disabled).toBe(true);
    expect(textOf(fixture)).toContain('admin.legalTerms.regressiveHint');

    // Defensive guard inside requestSchedule() too, for a draft that went stale between
    // opening the modal (startSchedule) and confirming it.
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromInput: { set: (value: string) => void };
      requestSchedule: () => void;
    };
    instance.startSchedule(staleDraft);
    instance.effectiveFromInput.set(inputDaysFromNow(5));
    instance.requestSchedule();
    fixture.detectChanges();

    expect(service.schedule).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.versionRegressiveSchedule');
  });

  it('bounds effectiveFrom to tomorrow-30 days when there is no ACTIVE version yet', async () => {
    const { fixture } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromMinInput: () => string;
      effectiveFromMaxInput: () => string;
    };
    instance.startSchedule(DRAFT);

    expect(instance.effectiveFromMinInput()).toBe(inputDaysFromNow(1));
    expect(instance.effectiveFromMaxInput()).toBe(inputDaysFromNow(30));
  });

  it('pushes the effectiveFrom minimum past tomorrow when the cooldown has not elapsed', async () => {
    const recentlyActivated: AdminTermsVersion = {
      ...ACTIVE,
      effectiveFrom: new Date().toISOString(),
    };
    const { fixture } = await createFixture([recentlyActivated], {
      minDaysBetweenVersions: 15,
      fallbackLocale: 'es',
    });
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromMinInput: () => string;
    };
    instance.startSchedule(DRAFT);

    // 15-day cooldown from today beats the "tomorrow" floor.
    expect(instance.effectiveFromMinInput()).toBe(
      utcInputDaysAfter(recentlyActivated.effectiveFrom ?? '', 15),
    );
  });

  it('computes the cooldown floor on the UTC calendar, matching the UTC midnight it sends', async () => {
    // Only Date is faked: "now" is a day after the active version, so the cooldown wins.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'));
    try {
      const { fixture } = await createFixture(
        [{ ...ACTIVE, effectiveFrom: '2026-10-01T00:00:00Z' }],
        { minDaysBetweenVersions: 30, fallbackLocale: 'es' },
      );
      const instance = fixture.componentInstance as unknown as {
        effectiveFromMinInput: () => string;
      };

      // The backend's cooldown ends 2026-10-31T00:00Z. Local calendar arithmetic in UTC-3
      // read the active date as Sep 30 and offered 2026-10-30, which then failed with a 409.
      expect(instance.effectiveFromMinInput()).toBe('2026-10-31');
    } finally {
      vi.useRealTimers();
    }
  });

  it('rounds the cooldown floor up a day when the active version is not UTC midnight (DEC-T08 seed)', async () => {
    // The seed migration stamps effectiveFrom with the exact migration instant, not
    // midnight - unlike every admin-scheduled version, which is always UTC midnight.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-18T10:00:00Z'));
    try {
      const { fixture } = await createFixture(
        [{ ...ACTIVE, effectiveFrom: '2026-10-18T03:45:17.912Z' }],
        { minDaysBetweenVersions: 7, fallbackLocale: 'es' },
      );
      const instance = fixture.componentInstance as unknown as {
        effectiveFromMinInput: () => string;
      };

      // Naive calendar-day arithmetic would offer 2026-10-25, whose UTC midnight the
      // backend's instant-based cooldown (2026-10-25T03:45:17.912Z) still rejects.
      expect(instance.effectiveFromMinInput()).toBe('2026-10-26');
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects an effectiveFrom outside the allowed window (e.g. today)', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    const instance = fixture.componentInstance as unknown as {
      startSchedule: (version: AdminTermsVersion) => void;
      effectiveFromInput: { set: (value: string) => void };
      requestSchedule: () => void;
    };
    instance.startSchedule(DRAFT);
    instance.effectiveFromInput.set(inputDaysFromNow(0)); // today: before the tomorrow floor
    instance.requestSchedule();
    fixture.detectChanges();

    expect(service.schedule).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.effectiveFromOutOfRange');
  });

  it('has no "minimum days between publications" settings UI on the page', async () => {
    const { fixture } = await createFixture([]);
    expect(textOf(fixture)).not.toContain('admin.legalTerms.minDaysBetweenVersions');
  });

  it('deletes a draft after confirming', async () => {
    const { fixture, service } = await createFixture([DRAFT]);
    findButton(fixture, 'admin.legalTerms.delete')?.click();
    fixture.detectChanges();

    const modal = elementOf(fixture).querySelector('generic-modal');
    const confirmButton = Array.from(modal?.querySelectorAll('button') ?? []).find(
      button => button.textContent?.trim() === 'admin.legalTerms.delete',
    );
    confirmButton?.click();
    fixture.detectChanges();

    expect(service.deleteDraft).toHaveBeenCalledWith('d1');
  });

  it('cancels a scheduled version after confirming', async () => {
    const { fixture, service } = await createFixture([SCHEDULED]);
    findButton(fixture, 'admin.legalTerms.cancelSchedule')?.click();
    fixture.detectChanges();

    const modal = elementOf(fixture).querySelector('generic-modal');
    const confirmButton = Array.from(modal?.querySelectorAll('button') ?? []).find(
      button => button.textContent?.trim() === 'admin.legalTerms.cancelSchedule',
    );
    confirmButton?.click();
    fixture.detectChanges();

    expect(service.cancel).toHaveBeenCalledWith('s1');
  });

  it('closes the delete and cancel-schedule confirmations when the modal is dismissed', async () => {
    const { fixture, service } = await createFixture([DRAFT, SCHEDULED]);

    findButton(fixture, 'admin.legalTerms.delete')?.click();
    fixture.detectChanges();
    fixture.debugElement.query(By.css('generic-modal')).triggerEventHandler('closed');
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-modal')).toBeNull();

    findButton(fixture, 'admin.legalTerms.cancelSchedule')?.click();
    fixture.detectChanges();
    fixture.debugElement.query(By.css('generic-modal')).triggerEventHandler('closed');
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-modal')).toBeNull();

    expect(service.deleteDraft).not.toHaveBeenCalled();
    expect(service.cancel).not.toHaveBeenCalled();
  });
});
