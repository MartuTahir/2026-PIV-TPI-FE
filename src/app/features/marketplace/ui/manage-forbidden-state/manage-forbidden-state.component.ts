import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Presentational forbidden state for the per-course manage pages (catalog
 * manage, publish offer, edit offer). Shown in place of the whole page
 * content when the signed-in user lacks `editCourseCatalog`, so a STUDENT
 * never sees the form nor triggers a request to tpi-market.
 */
@Component({
  selector: 'app-manage-forbidden-state',
  imports: [RouterLink, GenericButton, GenericEmptyState, TPipe],
  template: `
    <section class="manage-forbidden-state">
      <generic-empty-state
        [title]="'marketplace.errors.forbidden.title' | t"
        [description]="'marketplace.errors.forbidden.description' | t"
      >
        <generic-button action variant="gold" size="sm" routerLink="/marketplace">
          {{ 'marketplace.errors.forbidden.back' | t }}
        </generic-button>
      </generic-empty-state>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .manage-forbidden-state {
      display: flex;
      justify-content: center;
      padding: 4rem 1rem;
      color: var(--tpi-text);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageForbiddenStateComponent {}
