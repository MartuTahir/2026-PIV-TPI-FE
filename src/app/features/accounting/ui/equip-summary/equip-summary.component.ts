import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericIcon, GenericSpinner } from '@2026-p4-fe/ui';

import type { AccountingLoadError } from '../../data-access/accounting-error';
import { countUnits, groupByScope } from '../../data-access/accounting-stock';
import type { EquipSummary } from '../../data-access/accounting.models';
import { AccountingLoadErrorComponent } from '../accounting-load-error/accounting-load-error.component';

/**
 * What the student has at stake in a course, from Accounting `equip-summary`: lives (and
 * the ones a challenge in progress holds), the equipped items by scope and how many items
 * a challenge is using. It loads and fails on its own, so the rest of the page keeps going.
 */
@Component({
  selector: 'app-equip-summary',
  imports: [GenericBadge, GenericIcon, GenericSpinner, AccountingLoadErrorComponent],
  template: `
    <section class="summary" aria-labelledby="equip-summary-title">
      <h2 id="equip-summary-title" class="title">Resumen de equipamiento</h2>
      @if (error(); as failure) {
        <app-accounting-load-error [error]="failure" (retry)="retry.emit()" />
      } @else if (summary(); as current) {
        <dl class="facts">
          <div class="fact">
            <dt>
              <generic-icon name="heart" [size]="14" />
              Vidas
            </dt>
            <dd>
              {{ current.currentLives }}
              @if (current.reservedLives > 0) {
                <span class="muted">({{ current.reservedLives }} en juego en un desafío)</span>
              }
            </dd>
          </div>
          <div class="fact">
            <dt>Equipados</dt>
            <dd>{{ equippedCount() }}</dd>
          </div>
          <div class="fact">
            <dt>En uso en un desafío</dt>
            <dd>{{ reservedCount() }}</dd>
          </div>
        </dl>
        @if (equippedByScope().length > 0) {
          <ul class="scopes" aria-label="Equipados por alcance">
            @for (group of equippedByScope(); track group.section.scope) {
              <li>
                <generic-badge
                  [tone]="group.section.tone"
                  [appearance]="group.section.appearance"
                  size="sm"
                >
                  {{ group.section.label }}: {{ unitsOf(group.items) }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      } @else if (loading()) {
        <generic-spinner label="Cargando el resumen..." />
      }
    </section>
  `,
  styleUrl: './equip-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquipSummaryComponent {
  readonly summary = input<EquipSummary | undefined>(undefined);
  readonly loading = input(false);
  readonly error = input<AccountingLoadError | undefined>(undefined);
  readonly retry = output<void>();

  protected readonly equippedByScope = computed(() => groupByScope(this.summary()?.equipped ?? []));
  protected readonly equippedCount = computed(() => countUnits(this.summary()?.equipped ?? []));
  protected readonly reservedCount = computed(() => countUnits(this.summary()?.reserved ?? []));

  protected readonly unitsOf = countUnits;
}
