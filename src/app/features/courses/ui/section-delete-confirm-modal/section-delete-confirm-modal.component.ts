import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { SectionResponse } from '../../data-access/section.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';

/**
 * Confirmation modal for the logical removal (baja) of a section (US #2197 — T3).
 *
 * Clearly separated from the show/hide (visibility) action: this is a
 * destructive operation. It informs the number of affected activities and the
 * consequences before confirming. Cancelling performs no changes.
 */
@Component({
  selector: 'app-section-delete-confirm-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericCallout, GenericModal, TPipe],
  template: `
    <generic-modal
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      [title]="'courses.sectionDelete.title' | t"
      [subtitle]="section().title"
      size="sm"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      @if (error()) {
        <generic-callout tone="danger" [title]="'courses.sectionDelete.errorTitle' | t">
          <p>{{ error() }}</p>
        </generic-callout>
      }

      <p class="lead">
        {{ 'courses.sectionDelete.leadStart' | t }}
        <strong>{{ 'courses.sectionDelete.leadStrong' | t }}</strong>
        .
      </p>

      <ul class="consequences">
        <li>
          {{ 'courses.sectionDelete.affectsStart' | t }}
          <strong>{{ section().activeActivityCount }}</strong>
          {{ 'courses.sectionDelete.affectsEnd' | t }}
        </li>
        <li>{{ 'courses.sectionDelete.studentsLoseAccess' | t }}</li>
        <li>{{ 'courses.sectionDelete.dataKept' | t }}</li>
      </ul>

      <div class="modal-actions" footer>
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="submitting()"
          (click)="cancelled.emit()"
        >
          {{ 'courses.common.cancel' | t }}
        </generic-button>
        <generic-button
          type="button"
          variant="danger"
          [disabled]="submitting()"
          [attr.aria-label]="'courses.sectionDelete.confirmAria' | t: { title: section().title }"
          (click)="confirmed.emit()"
        >
          {{ (submitting() ? 'courses.settings.deleting' : 'courses.sectionCard.menu.delete') | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .lead {
      margin: 0 0 0.75rem;
    }

    .consequences {
      margin: 0;
      padding-left: 1.1rem;
      display: grid;
      gap: 0.35rem;
      color: var(--text-primary);
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    @media (max-width: 32rem) {
      .modal-actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionDeleteConfirmModalComponent {
  readonly section = input.required<SectionResponse>();
  readonly submitting = input(false);
  readonly error = input('');

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
