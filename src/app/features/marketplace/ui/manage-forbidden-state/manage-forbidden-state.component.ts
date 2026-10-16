import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Presentational forbidden state for the per-course manage pages (catalog
 * manage, publish offer, edit offer). Shown in place of the whole page
 * content when the signed-in user lacks `editCourseCatalog`, so a STUDENT
 * never sees the form nor triggers a request to tpi-market.
 */
@Component({
  selector: 'app-manage-forbidden-state',
  imports: [RouterLink, GenericButtonStyle, GenericEmptyState, TPipe],
  template: `
    <section class="manage-forbidden-state">
      <generic-empty-state
        [title]="'marketplace.errors.forbidden.title' | t"
        [description]="'marketplace.errors.forbidden.description' | t"
      >
        <a genericButton action variant="gold" size="sm" routerLink="/marketplace">
          {{ 'marketplace.errors.forbidden.back' | t }}
        </a>
      </generic-empty-state>
    </section>
  `,
  styleUrl: './manage-forbidden-state.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageForbiddenStateComponent {}
