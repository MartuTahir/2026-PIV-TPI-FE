import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
/**
 * The "open the detail of a fact" affordance of a timeline row (DSH-004).
 *
 * PLACEHOLDER / HOOK — user #6437 ("Abrir el detalle de un hecho cuando lo
 * necesito") belongs to the backend author, who owns the contract of
 * `GET /events/{eventId}/payload` and the per-type detail (#6579). This
 * component renders the control and emits the intent, but the panel does NOT
 * fetch the payload yet: the endpoint returns a free-form `JsonNode` whose
 * per-type shape is not defined, so wiring it now would mean inventing the
 * contract.
 *
 * To finish #6437 when the contract lands:
 * 1. Add `evidencePayloadEndpoint(attemptId, eventId)` and a lazy
 *    `httpResource` to `EvidencePanelService`, created on demand (never on
 *    page load: 20.000 rows must not fire 20.000 reads).
 * 2. Handle `payloadErased` as the CON-008 erasure marker, and the 404
 *    `event-not-found` of an event outside the attempt.
 * 3. Replace the container's `onDetailRequested` no-op with the read and a
 *    detail view, rendering per `type` (#6579).
 */
@Component({
  selector: 'app-evidence-entry-detail-action',
  imports: [GenericButton, TPipe],
  template: `
    <generic-button
      variant="ghost"
      size="sm"
      [disabled]="!available()"
      [attr.aria-label]="
        available()
          ? ('evidencePanel.detail.ariaAvailable' | t)
          : ('evidencePanel.detail.ariaUnavailable' | t)
      "
      [attr.title]="
        available()
          ? ('evidencePanel.detail.titleAvailable' | t)
          : ('evidencePanel.detail.titleUnavailable' | t)
      "
      (click)="onClick()"
    >
      {{ 'evidencePanel.detail.action' | t }}
    </generic-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceEntryDetailActionComponent {
  /**
   * Whether the payload of the event can be read. False when it is missing or
   * erased (CON-008): the control stays visible but disabled, so the professor
   * sees the affordance exists and why it is unavailable.
   */
  readonly available = input(false);

  /** Emitted when the professor asks for the detail of a fact. */
  readonly detailRequested = output<void>();

  /** Emits the intent only when the detail is available. */
  onClick(): void {
    if (this.available()) {
      this.detailRequested.emit();
    }
  }
}
