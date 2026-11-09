import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../i18n/i18n-testing';
import { TermsPageComponent } from './terms-page.component';

describe('TermsPageComponent', () => {
  it('titles the page as the sidebar entry and says where the terms will go', () => {
    TestBed.configureTestingModule({
      imports: [TermsPageComponent],
      providers: [
        provideFakeI18n({
          'navbar.sidebar.terms': 'Términos y condiciones',
          'navbar.sidebar.termsPlaceholder': 'Aquí irían los términos y condiciones.',
        }),
      ],
    });
    const fixture = TestBed.createComponent(TermsPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('generic-title')?.textContent?.trim()).toBe('Términos y condiciones');
    expect(host.textContent).toContain('Aquí irían los términos y condiciones.');
  });
});
