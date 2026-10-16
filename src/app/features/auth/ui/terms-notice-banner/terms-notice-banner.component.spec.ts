import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { TermsService } from '../../data-access/terms.service';
import { TermsNoticeBannerComponent } from './terms-notice-banner.component';

const DOC_NO_DEADLINE: TermsOfServiceDocument = {
  versionCode: 'v4',
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: null,
  changeSummary: 'Resumen de la v4.',
  sections: { STUDENT: '', PROFESSOR: '', GESTOR: '', ADMIN: '' },
  upcoming: null,
};

const DOC_WITH_DEADLINE: TermsOfServiceDocument = {
  ...DOC_NO_DEADLINE,
  enforcementDate: '2026-03-01T00:00:00Z',
};

interface FakeStore {
  newerTermsAvailable: ReturnType<typeof vi.fn>;
  termsReacceptanceRequired: ReturnType<typeof vi.fn>;
  patchClaims: ReturnType<typeof vi.fn>;
}

function fakeStore(newer: boolean, pending = false): FakeStore {
  return {
    newerTermsAvailable: vi.fn(() => newer),
    termsReacceptanceRequired: vi.fn(() => pending),
    patchClaims: vi.fn(),
  };
}

function fakeTermsService(doc: TermsOfServiceDocument | undefined): TermsService {
  const resource = {
    value: (): TermsOfServiceDocument | undefined => doc,
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
    dismissTermsNotice: vi.fn(() => of(undefined)),
    acceptTerms: vi.fn(() => of(undefined)),
  } as unknown as TermsService;
}

async function createFixture(
  store: FakeStore,
  terms: TermsService,
): Promise<ComponentFixture<TermsNoticeBannerComponent>> {
  await TestBed.configureTestingModule({
    imports: [TermsNoticeBannerComponent],
    providers: [
      provideFakeI18n({ 'termsNotice.withDeadline': 'Desde {{ date }} es obligatorio.' }),
      { provide: TokenStoreService, useValue: store },
      { provide: TermsService, useValue: terms },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TermsNoticeBannerComponent);
  fixture.detectChanges();
  return fixture;
}

describe('TermsNoticeBannerComponent', () => {
  it('stays hidden when there is no newer version', async () => {
    const fixture = await createFixture(fakeStore(false), fakeTermsService(DOC_NO_DEADLINE));
    expect(elementOf(fixture).querySelector('generic-callout')).toBeFalsy();
  });

  it('stays hidden when the gate is already blocking (shows /accept-terms instead)', async () => {
    const fixture = await createFixture(fakeStore(true, true), fakeTermsService(DOC_NO_DEADLINE));
    expect(elementOf(fixture).querySelector('generic-callout')).toBeFalsy();
  });

  it('shows the simple variant with no deadline, and no Accept-now button', async () => {
    const fixture = await createFixture(fakeStore(true), fakeTermsService(DOC_NO_DEADLINE));
    expect(textOf(fixture)).toContain('Resumen de la v4.');
    const buttons = Array.from(elementOf(fixture).querySelectorAll('generic-button'));
    expect(buttons).toHaveLength(1);
  });

  it('shows the countdown variant with both actions when there is a deadline', async () => {
    const fixture = await createFixture(fakeStore(true), fakeTermsService(DOC_WITH_DEADLINE));
    expect(textOf(fixture)).toContain('Desde');
    expect(textOf(fixture)).toContain('2026');
    expect(textOf(fixture)).toContain('es obligatorio.');
    const buttons = Array.from(elementOf(fixture).querySelectorAll('generic-button'));
    expect(buttons).toHaveLength(2);
  });

  it('dismiss() calls dismissTermsNotice and clears newerTermsAvailable', async () => {
    const store = fakeStore(true);
    const terms = fakeTermsService(DOC_NO_DEADLINE);
    const fixture = await createFixture(store, terms);

    (fixture.componentInstance as unknown as { dismiss(): void }).dismiss();

    expect(terms.dismissTermsNotice).toHaveBeenCalledTimes(1);
    expect(store.patchClaims).toHaveBeenCalledWith({ newerTermsAvailable: false });
  });

  it('acceptNow() accepts the resolved version and clears both claims', async () => {
    const store = fakeStore(true);
    const terms = fakeTermsService(DOC_WITH_DEADLINE);
    const fixture = await createFixture(store, terms);

    (fixture.componentInstance as unknown as { acceptNow(): void }).acceptNow();

    expect(terms.acceptTerms).toHaveBeenCalledWith('v4');
    expect(store.patchClaims).toHaveBeenCalledWith({
      newerTermsAvailable: false,
      termsReacceptanceRequired: false,
    });
  });

  it('leaves the claim untouched when dismiss fails', async () => {
    const store = fakeStore(true);
    const terms = fakeTermsService(DOC_NO_DEADLINE);
    (terms.dismissTermsNotice as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => new Error('down')),
    );
    const fixture = await createFixture(store, terms);

    (fixture.componentInstance as unknown as { dismiss(): void }).dismiss();

    expect(store.patchClaims).not.toHaveBeenCalled();
  });
});
