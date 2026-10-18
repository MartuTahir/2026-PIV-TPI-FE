import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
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

async function createFixture(): Promise<ComponentFixture<TermsNoticeBannerComponent>> {
  await TestBed.configureTestingModule({
    imports: [TermsNoticeBannerComponent],
    providers: [
      provideFakeI18n({ 'termsNotice.withDeadline': 'Desde {{ date }} es obligatorio.' }),
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TermsNoticeBannerComponent);
  fixture.detectChanges();
  return fixture;
}

describe('TermsNoticeBannerComponent', () => {
  it('stays hidden when not visible', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', false);
    fixture.componentRef.setInput('doc', DOC_NO_DEADLINE);
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('generic-callout')).toBeFalsy();
  });

  it('stays hidden when visible but the document has not loaded yet', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('generic-callout')).toBeFalsy();
  });

  it('shows the simple variant with no deadline, and no Accept-now button', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('doc', DOC_NO_DEADLINE);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Resumen de la v4.');
    const buttons = Array.from(elementOf(fixture).querySelectorAll('generic-button'));
    expect(buttons).toHaveLength(1);
  });

  it('shows the countdown variant with both actions when there is a deadline', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('doc', DOC_WITH_DEADLINE);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Desde');
    expect(textOf(fixture)).toContain('2026');
    expect(textOf(fixture)).toContain('es obligatorio.');
    const buttons = Array.from(elementOf(fixture).querySelectorAll('generic-button'));
    expect(buttons).toHaveLength(2);
  });

  it('emits dismiss when "Entendido" is clicked', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('doc', DOC_NO_DEADLINE);
    fixture.detectChanges();
    const onDismiss = vi.fn();
    fixture.componentInstance.dismiss.subscribe(onDismiss);

    elementOf(fixture)
      .querySelector('generic-button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('emits acceptNow when "Aceptar ya mismo" is clicked', async () => {
    const fixture = await createFixture();
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('doc', DOC_WITH_DEADLINE);
    fixture.detectChanges();
    const onAcceptNow = vi.fn();
    fixture.componentInstance.acceptNow.subscribe(onAcceptNow);

    elementOf(fixture)
      .querySelector('generic-button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onAcceptNow).toHaveBeenCalledTimes(1);
  });
});
