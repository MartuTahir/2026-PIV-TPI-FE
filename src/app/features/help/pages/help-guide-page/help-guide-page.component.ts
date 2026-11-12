import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** Placeholder for a catalog guide until its content is published. */
@Component({
  selector: 'app-help-guide-page',
  imports: [RouterLink, GenericButtonStyle, GenericEmptyState, TPipe],
  template: `
    <section class="guide-placeholder">
      <generic-empty-state
        [title]="'helpCenter.catalog.guidePendingTitle' | t"
        [description]="'helpCenter.catalog.guidePendingBody' | t"
      >
        <a action genericButton variant="primary" routerLink="/help">
          {{ 'helpCenter.back' | t }}
        </a>
      </generic-empty-state>
    </section>
  `,
  styles: `
    .guide-placeholder {
      max-width: 59.375rem;
      margin: 0 auto;
      padding: var(--space-6, 1.5rem);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpGuidePageComponent {}
