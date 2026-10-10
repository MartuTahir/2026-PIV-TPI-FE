import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

/**
 * The teacher entry point of the evidence panel (DSH-001, Q4): a link on the
 * attempt page that opens the evidence view at its own URL. It is only rendered
 * for a caller with the `viewAttemptEvidence` capability, so a student never sees
 * it. Hiding the control is UX, not authorization: the backend enforces TML-021.
 */
@Component({
  selector: 'app-evidence-entry-link',
  imports: [GenericButton, TPipe],
  template: `
    @if (canReview()) {
      <generic-button variant="ghost" size="sm" (click)="openEvidence()">
        {{ 'evidencePanel.entry.viewEvidence' | t }}
      </generic-button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceEntryLinkComponent {
  /** The attempt whose evidence is reviewed. */
  readonly intentoId = input.required<string>();

  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  /** Navigates to the evidence view for the current attempt. */
  openEvidence(): void {
    void this.router.navigate(['/challenges/practical/attempts', this.intentoId(), 'evidence']);
  }

  /**
   * Whether the caller may review evidence. It reads the capability, never a role
   * directly.
   * @returns true when the link must be shown
   */
  canReview(): boolean {
    return this.permissions.can('viewAttemptEvidence');
  }
}
