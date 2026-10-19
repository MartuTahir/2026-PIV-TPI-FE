import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericEmptyState,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import type { BackendRoadmapSummary } from '../../../roadmap/data-access/roadmap-http/backend-roadmap.dto';
import type { RankingOrder } from '../../data-access/ranking.models';

const ROADMAP_API_PREFIX = '/roadmap';

/**
 * Staff-only control that lets teachers switch the cohort ranking order
 * between total XP and challenge grade average (SCORE) (T-45.11, HU-45 CA5).
 * Issues a PATCH /roadmaps/{roadmapId} and notifies on success.
 */
@Component({
  selector: 'app-ranking-order-selector',
  imports: [GenericButton, GenericEmptyState, GenericSelect, TPipe],
  templateUrl: './ranking-order-selector.component.html',
  styleUrl: './ranking-order-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingOrderSelectorComponent {
  readonly roadmapId = input.required<string>();
  readonly currentOrder = input<RankingOrder>('XP');
  readonly disabled = input<boolean>(false);

  readonly orderChanged = output<RankingOrder>();

  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isSaving = signal(false);
  protected readonly hasError = signal(false);
  protected readonly pendingOrder = signal<RankingOrder | null>(null);

  protected readonly selectedOrder = linkedSignal<RankingOrder>(() => this.currentOrder());

  protected readonly options = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'XP', label: this.i18n.t('ranking.order.xp') },
      { value: 'SCORE', label: this.i18n.t('ranking.order.score') },
    ];
  });

  protected onOrderSelect(value: string): void {
    if (value !== 'XP' && value !== 'SCORE') return;
    if (value === this.currentOrder()) {
      this.selectedOrder.set(value);
      return;
    }
    this.saveOrder(value);
  }

  protected retry(): void {
    const target = this.pendingOrder();
    if (target) {
      this.saveOrder(target);
    }
  }

  protected cancel(): void {
    this.hasError.set(false);
    this.pendingOrder.set(null);
    this.selectedOrder.set(this.currentOrder());
  }

  private saveOrder(order: RankingOrder): void {
    const id = this.roadmapId();
    if (!id) return;

    this.isSaving.set(true);
    this.hasError.set(false);
    this.pendingOrder.set(order);

    this.http
      .patch<ApiResponse<BackendRoadmapSummary>>(
        `${ROADMAP_API_PREFIX}/roadmaps/${id}`,
        { rankingOrder: order },
        { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.hasError.set(false);
          this.selectedOrder.set(order);
          this.pendingOrder.set(null);
          this.orderChanged.emit(order);
        },
        error: () => {
          this.isSaving.set(false);
          this.hasError.set(true);
        },
      });
  }
}
