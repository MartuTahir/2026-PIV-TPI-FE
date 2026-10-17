import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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

const DRAFT: AdminTermsVersion = {
  id: 'd1',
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
    create: vi.fn(() => of(DRAFT)),
    update: vi.fn(() => of(DRAFT)),
    schedule: vi.fn(() => of(SCHEDULED)),
    cancel: vi.fn(() => of(DRAFT)),
    deleteDraft: vi.fn(() => of(undefined)),
    updateSettings: vi.fn(() => of(settings)),
  } as unknown as AdminTermsService;
  return { service, versionsResource };
}

async function createFixture(versions: AdminTermsVersion[]): Promise<{
  fixture: ComponentFixture<LegalTermsPageComponent>;
  service: AdminTermsService;
}> {
  const { service } = fakeAdminTermsService(versions);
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

  it('sends version_code on create and blocks saving without one', async () => {
    const { fixture, service } = await createFixture([]);
    const instance = fixture.componentInstance as unknown as {
      startCreate: () => void;
      setVersionCode: (value: string) => void;
      saveDraft: () => void;
    };
    instance.startCreate();
    instance.saveDraft();
    fixture.detectChanges();

    // No version code yet: must not call create(), and must surface the hint instead.
    expect(service.create).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('admin.legalTerms.errors.versionCodeRequired');

    instance.setVersionCode('v2');
    instance.saveDraft();

    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ versionCode: 'v2' }));
  });

  it('resends the current fallback locale when saving settings (backend requires it)', async () => {
    const { fixture, service } = await createFixture([]);
    const instance = fixture.componentInstance as unknown as {
      settingsMinDays: { set: (value: string) => void };
      saveSettings: () => void;
    };
    instance.settingsMinDays.set('10');
    instance.saveSettings();

    expect(service.updateSettings).toHaveBeenCalledWith({
      minDaysBetweenVersions: 10,
      fallbackLocale: 'es',
    });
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
});
