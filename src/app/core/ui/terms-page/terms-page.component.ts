import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericText, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../i18n';

/**
 * "Términos y condiciones" of the sidebar footer. A placeholder page for now: it says where the
 * terms will go, so the entry leads somewhere definite until the legal text lands here.
 */
@Component({
  selector: 'app-terms-page',
  imports: [GenericText, GenericTitle, TPipe],
  template: `
    <section class="page">
      <generic-title [level]="1">{{ 'navbar.sidebar.terms' | t }}</generic-title>
      <generic-text>{{ 'navbar.sidebar.termsPlaceholder' | t }}</generic-text>
    </section>
  `,
  styles: `
    .page {
      display: grid;
      gap: var(--page-gap);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermsPageComponent {}
