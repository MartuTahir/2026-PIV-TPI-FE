import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';

import { GenericButton, GenericEmptyState, GenericSelect } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { RankingOrder } from '../../data-access/ranking.models';

/**
 * Staff-only presentational control to pick between XP and SCORE ranking order (T-45.11, HU-45 CA5).
 * Pure visual component: receives state via inputs and emits user interactions via outputs.
 */
@Component({
  selector: 'app-ranking-order-selector',
  imports: [GenericButton, GenericEmptyState, GenericSelect, TPipe],
  templateUrl: './ranking-order-selector.component.html',
  styleUrl: './ranking-order-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingOrderSelectorComponent {
  readonly currentOrder = input<RankingOrder>('XP');
  readonly saving = input<boolean>(false);
  readonly error = input<boolean>(false);

  readonly orderSelected = output<RankingOrder>();
  readonly retry = output<void>();
  readonly cancelled = output<void>();

  protected readonly selected = linkedSignal(() => this.currentOrder());

  protected onOrderSelect(value: string): void {
    if (value !== 'XP' && value !== 'SCORE') return;
    if (value === this.currentOrder()) return;
    this.orderSelected.emit(value);
  }

  protected onCancel(): void {
    this.selected.set(this.currentOrder());
    this.cancelled.emit();
  }
}
