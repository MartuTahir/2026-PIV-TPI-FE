import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../../../core/services/permissions.service';

/**
 * The teacher entry point of the evidence panel (DSH-001, Q4): a link on the
 * attempt page that opens the evidence view at its own URL. It is only rendered
 * for a caller with the `viewAttemptEvidence` capability, so a student never sees
 * it. Hiding the control is UX, not authorization: the backend enforces TML-021.
 */
@Component({
  selector: 'app-evidence-entry-link',
  imports: [RouterLink, GenericButton],
  template: `
    @if (canReview()) {
      <a
        class="entry"
        [routerLink]="['/challenges/practical/attempts', intentoId(), 'evidence']"
        aria-label="Ver la evidencia del intento"
      >
        <generic-button variant="ghost" size="sm">Ver evidencia</generic-button>
      </a>
    }
  `,
  styles: `
    .entry {
      text-decoration: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceEntryLinkComponent {
  /** The attempt whose evidence is reviewed. */
  readonly intentoId = input.required<string>();

  private readonly permissions = inject(PermissionsService);

  /**
   * Whether the caller may review evidence. It reads the capability, never a role
   * directly.
   * @returns true when the link must be shown
   */
  canReview(): boolean {
    return this.permissions.can('viewAttemptEvidence');
  }
}
