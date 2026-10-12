import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericModal, GenericSpinner } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Status and activate/deactivate action for one offer in the professor catalog
 * management (US-96 · Task #966).
 *
 * - The status is shown as text ("Activa" / "Inactiva"), not only with color.
 * - Deactivating asks for confirmation; activating does not (it is reversible).
 * - An expired publication (`expired = true`) shows "Vencida" and offers no action:
 *   tpi-market rejects reactivating it (`offer-update-not-allowed`, US-6518 T03).
 * - While the request runs (`processing = true`) the action is disabled and shows the
 *   institutional spinner. The state is announced once through a polite live region;
 *   the spinner is hidden from assistive technology so it is not announced twice.
 *
 * Presentational component: it only emits the requested status and does not know any
 * service. The container is expected to call
 * `CatalogManageService.update(courseId, offerId, { active })` (PR #14, pending merge)
 * and pass back `active`, `processing` and `error`:
 *
 * ```typescript
 * readonly processingOfferId = signal<number | null>(null);
 * readonly statusError = signal<string | null>(null);
 *
 * onStatusChange(offer: CourseCatalogManageOffer, active: boolean): void {
 *   this.processingOfferId.set(offer.id);
 *   this.statusError.set(null);
 *   this.catalogManage
 *     .update(offer.courseId, offer.id, { active })
 *     .pipe(finalize(() => this.processingOfferId.set(null)))
 *     .subscribe({
 *       next: () => this.reloadOffers(),
 *       error: () => this.statusError.set('No se pudo cambiar el estado. Probá de nuevo.'),
 *     });
 * }
 * ```
 *
 * The front only requests the change: the backend (task #965) is what guarantees that a
 * deactivated offer cannot be purchased, even with a stale storefront open.
 */
@Component({
  selector: 'app-offer-status-toggle',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericModal,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <div class="offer-status">
      <generic-badge [tone]="statusTone()" appearance="outline" size="sm">
        {{ statusLabel() }}
      </generic-badge>

      @if (expired()) {
        <span class="expired-hint">{{ 'marketplace.misc.statusToggle.expiredHint' | t }}</span>
      } @else {
        <generic-button
          [variant]="active() ? 'ghost' : 'green'"
          size="sm"
          [disabled]="isDisabled()"
          (click)="onActionClick()"
        >
          @if (processing()) {
            <span aria-hidden="true"><generic-spinner size="sm" /></span>
          }
          {{ actionLabel() }}
          <span class="visually-hidden">{{ offerName() }}</span>
        </generic-button>
      }
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    <span class="visually-hidden" aria-live="polite">
      @if (processing()) {
        {{ processingLabel() }}
      }
    </span>

    <generic-modal [(open)]="isConfirmOpen" [title]="confirmTitle()" size="sm">
      <p>
        {{ 'marketplace.misc.statusToggle.confirmBody' | t: { name: offerName() } }}
      </p>
      <div footer class="confirm-actions">
        <generic-button variant="ghost" size="sm" (click)="cancelDeactivation()">
          {{ 'marketplace.misc.statusToggle.cancel' | t }}
        </generic-button>
        <generic-button variant="magenta" size="sm" (click)="confirmDeactivation()">
          {{ 'marketplace.misc.statusToggle.confirm' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: [
    `
      :host {
        position: relative;
        display: inline-block;
      }

      .offer-status {
        display: inline-flex;
        align-items: center;
        gap: 0.75rem;
      }

      .expired-hint {
        font-size: 0.8rem;
        color: var(--tpi-text-secondary);
      }

      .confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
      }

      .error {
        margin: 0.5rem 0 0;
        color: var(--tpi-danger, #b42318);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferStatusToggleComponent {
  private readonly i18n = inject(I18nPort);

  /** Current publication status of the offer. */
  readonly active = input.required<boolean>();

  /** Offer name, used in the confirmation and for screen readers. */
  readonly offerName = input.required<string>();

  /** True while the status change request is running. */
  readonly processing = input(false);

  /** Disables the action for other reasons (e.g. missing permissions). */
  readonly disabled = input(false);

  /** The publication deadline passed: the offer cannot be reactivated (see `publicationState`). */
  readonly expired = input(false);

  /** Error message from the last attempt, if any. */
  readonly error = input<string | null>(null);

  /** Emits the requested status: `false` to deactivate, `true` to activate. */
  readonly statusChange = output<boolean>();

  /**
   * Bound with `[title]` instead of a static `title` attribute: a static attribute also stays
   * on the `<generic-modal>` host element and the browser shows it as a native tooltip.
   */
  protected readonly confirmTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.misc.statusToggle.confirmTitle');
  });

  protected readonly isConfirmOpen = signal(false);

  protected readonly isDisabled = computed(
    () => this.processing() || this.disabled() || this.expired(),
  );
  protected readonly statusLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      `marketplace.misc.statusToggle.${this.expired() ? 'expired' : this.active() ? 'active' : 'inactive'}`,
    );
  });
  protected readonly statusTone = computed(() =>
    this.expired() ? 'gold' : this.active() ? 'green' : 'neutral',
  );
  protected readonly actionLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      `marketplace.misc.statusToggle.${this.active() ? 'deactivate' : 'activate'}`,
    );
  });
  protected readonly processingLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      `marketplace.misc.statusToggle.${this.active() ? 'deactivating' : 'activating'}`,
    );
  });

  protected onActionClick(): void {
    // Defensive guard: ignore any click that still reaches the host while disabled.
    if (this.isDisabled()) {
      return;
    }
    if (this.active()) {
      this.isConfirmOpen.set(true);
      return;
    }
    this.statusChange.emit(true);
  }

  protected confirmDeactivation(): void {
    this.isConfirmOpen.set(false);
    this.statusChange.emit(false);
  }

  protected cancelDeactivation(): void {
    this.isConfirmOpen.set(false);
  }
}
