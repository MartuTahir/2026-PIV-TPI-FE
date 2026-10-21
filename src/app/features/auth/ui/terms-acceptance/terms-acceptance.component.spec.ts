import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { TermsService } from '../../data-access/terms.service';
import { TermsAcceptanceComponent } from './terms-acceptance.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
}

const DOC: TermsOfServiceDocument = {
  versionCode: 'v2',
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: null,
  changeSummary: 'Resumen de cambios de la v2.',
  sections: {
    STUDENT: 'Texto completo para estudiantes.',
    PROFESSOR: 'Texto completo para profesores.',
    GESTOR: 'Texto completo para gestores.',
    ADMIN: 'Texto completo para administradores.',
  },
  upcoming: null,
};

function fakeResource(state: {
  value?: TermsOfServiceDocument;
  isLoading?: boolean;
  error?: unknown;
}): FakeResource<TermsOfServiceDocument> {
  return {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
  };
}

async function createFixture(
  resource: FakeResource<TermsOfServiceDocument>,
): Promise<ComponentFixture<TermsAcceptanceComponent>> {
  await TestBed.configureTestingModule({
    imports: [TermsAcceptanceComponent],
    providers: [
      provideFakeI18n(),
      {
        provide: TermsService,
        useValue: {
          currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
            resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
        },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TermsAcceptanceComponent);
  fixture.componentRef.setInput('role', 'STUDENT');
  return fixture;
}

describe('TermsAcceptanceComponent', () => {
  it('shows a spinner while the current version is loading', async () => {
    const fixture = await createFixture(fakeResource({ isLoading: true }));
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-spinner')).toBeTruthy();
    expect(elementOf(fixture).querySelector('generic-checkbox')).toBeFalsy();
  });

  it('shows an inline error when the current version fails to load', async () => {
    const fixture = await createFixture(fakeResource({ error: new Error('boom') }));
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-callout')).toBeTruthy();
    expect(elementOf(fixture).querySelector('generic-checkbox')).toBeFalsy();
  });

  it('shows the change summary before the full text, and the section matching the role', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.detectChanges();
    const text = textOf(fixture);
    expect(text).toContain('Resumen de cambios de la v2.');
    expect(text).toContain('Texto completo para estudiantes.');
    expect(text).not.toContain('Texto completo para profesores.');
  });

  it('emits the resolved versionCode once the document loads', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    let resolved: string | null | undefined;
    fixture.componentInstance.versionResolved.subscribe(value => (resolved = value));
    fixture.detectChanges();
    expect(resolved).toBe('v2');
  });

  it('emits null while there is no document to accept', async () => {
    const fixture = await createFixture(fakeResource({ isLoading: true }));
    let resolved: string | null | undefined = 'untouched';
    fixture.componentInstance.versionResolved.subscribe(value => (resolved = value));
    fixture.detectChanges();
    expect(resolved).toBeNull();
  });

  it('keeps the last resolved versionCode while a later reload (e.g. a language switch) is in flight', async () => {
    const state: { value?: TermsOfServiceDocument; isLoading?: boolean } = { value: DOC };
    const fixture = await createFixture(fakeResource(state));
    let resolved: string | null | undefined;
    fixture.componentInstance.versionResolved.subscribe(value => (resolved = value));
    fixture.detectChanges();
    expect(resolved).toBe('v2');

    state.value = undefined;
    state.isLoading = true;
    fixture.detectChanges();
    expect(resolved).toBe('v2');
  });

  it('keeps the change summary above the disclosure by default', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.detectChanges();
    const root = elementOf(fixture);
    expect(root.querySelector('.change-summary')).toBeTruthy();
    expect(root.querySelector('generic-disclosure .change-summary')).toBeNull();
  });

  it('folds the change summary into the disclosure when summaryInside is set', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.componentRef.setInput('summaryInside', true);
    fixture.detectChanges();
    const root = elementOf(fixture);
    expect(root.querySelector('generic-disclosure .change-summary')?.textContent).toContain(
      'Resumen de cambios de la v2.',
    );
    expect(root.querySelectorAll('.change-summary').length).toBe(1);
  });

  it('describes the disclosure under its title, like the other collapsibles', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('.tpi-disc-sum')?.textContent).toContain(
      'termsAcceptance.viewFullSummary',
    );
  });

  it('hides the checkbox when showCheckbox is false', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.componentRef.setInput('showCheckbox', false);
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-checkbox')).toBeFalsy();
  });

  it('emits checkboxBlur when focus leaves the checkbox, so the host can mark it touched', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.detectChanges();
    let blurs = 0;
    fixture.componentInstance.checkboxBlur.subscribe(() => blurs++);
    elementOf(fixture)
      .querySelector('generic-checkbox')
      ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(blurs).toBe(1);
  });

  it('toggles the checked model directly, the way register-page wires the checkbox', async () => {
    const fixture = await createFixture(fakeResource({ value: DOC }));
    fixture.detectChanges();
    expect(fixture.componentInstance.checked()).toBe(false);
    fixture.componentInstance.checked.set(true);
    expect(fixture.componentInstance.checked()).toBe(true);
  });
});
