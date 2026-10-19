import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericItemIcon, GenericSkeleton } from '@2026-p4-fe/ui';

import type { AccountingLoadError } from '../../data-access/accounting-error';
import { countUnits, groupByScope } from '../../data-access/accounting-stock';
import type { EquipSummary } from '../../data-access/accounting.models';
import { AccountingLoadErrorComponent } from '../accounting-load-error/accounting-load-error.component';
import { TPipe } from '../../../../core/i18n';

/**
 * What the student has at stake in a course, from Accounting `equip-summary`: lives (and
 * the ones a challenge in progress holds), the equipped items by scope and how many items
 * a challenge is using. It loads and fails on its own, so the rest of the page keeps going.
 */
@Component({
  selector: 'app-equip-summary',
  imports: [TPipe, GenericBadge, GenericItemIcon, GenericSkeleton, AccountingLoadErrorComponent],
  template: `
    <section class="summary" aria-labelledby="equip-summary-title">
      <h2 id="equip-summary-title" class="title">{{ 'accounting.summary.title' | t }}</h2>
      <!-- Always mounted, so the first load is announced once without a spinner. -->
      <p class="tpi-sr-only" role="status">
        @if (firstLoad()) {
          {{ 'accounting.summary.loading' | t }}
        }
      </p>
      @if (error(); as failure) {
        <app-accounting-load-error [error]="failure" (retry)="retry.emit()" />
      } @else if (summary(); as current) {
        <dl class="facts">
          <div class="fact">
            <dt>
              <generic-item-icon kind="heart" [size]="14" />
              {{ 'accounting.summary.lives' | t }}
            </dt>
            <dd>
              {{ current.currentLives }}
              @if (current.reservedLives > 0) {
                <span class="muted">
                  {{ 'accounting.summary.livesAtStake' | t: { count: current.reservedLives } }}
                </span>
              }
            </dd>
          </div>
          <div class="fact">
            <dt>{{ 'accounting.summary.equipped' | t }}</dt>
            <dd>{{ equippedCount() }}</dd>
          </div>
          <div class="fact">
            <dt>{{ 'accounting.summary.reserved' | t }}</dt>
            <dd>{{ reservedCount() }}</dd>
          </div>
        </dl>
        @if (equippedByScope().length > 0) {
          <ul class="scopes" [attr.aria-label]="'accounting.summary.byScope' | t">
            @for (group of equippedByScope(); track group.section.scope) {
              <li>
                <generic-badge
                  [tone]="group.section.tone"
                  [appearance]="group.section.appearance"
                  size="sm"
                >
                  {{ group.section.labelKey | t }}: {{ unitsOf(group.items) }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      } @else if (loading()) {
        <div class="loading" aria-busy="true">
          <generic-skeleton variant="text" [lines]="3" />
        </div>
      }
    </section>
  `,
  styleUrl: './equip-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquipSummaryComponent {
  /** Loading with nothing to show yet: the skeleton is up and the status says so. */
  protected readonly firstLoad = computed(() => this.loading() && !this.error() && !this.summary());

  readonly summary = input<EquipSummary | undefined>(undefined);
  readonly loading = input(false);
  readonly error = input<AccountingLoadError | undefined>(undefined);
  readonly retry = output<void>();

  protected readonly equippedByScope = computed(() => groupByScope(this.summary()?.equipped ?? []));
  protected readonly equippedCount = computed(() => countUnits(this.summary()?.equipped ?? []));
  protected readonly reservedCount = computed(() => countUnits(this.summary()?.reserved ?? []));

  protected readonly unitsOf = countUnits;
}
