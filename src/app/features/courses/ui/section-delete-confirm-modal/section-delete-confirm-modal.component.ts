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
  imports: [TPipe, OverlayFocusDirective, GenericButton, GenericCallout, GenericModal],
  template: `
    <generic-modal
      [open]="true"
      [title]="'courses.sectionDelete.darDeBajaLaSeccion' | t"
      [subtitle]="section().title"
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      @if (error()) {
        <generic-callout tone="red" [title]="'courses.sectionDelete.noSePudoDarDe' | t">
          <p>{{ error() }}</p>
        </generic-callout>
      }

      <p class="lead">
        {{ 'courses.sectionDelete.estaAccionDaDeBaja' | t }}
        <strong>{{ 'courses.sectionDelete.noSePuedeRestaurarDesde' | t }}</strong>
        .
      </p>

      <ul class="consequences">
        <li>
          {{ 'courses.sectionDelete.afectaA' | t }}
          <strong>{{ section().activeActivityCount }}</strong>
          actividad(es) activa(s).
        </li>
        <li>{{ 'courses.sectionDelete.losEstudiantesDejaranDeVer' | t }}</li>
        <li>{{ 'courses.sectionDelete.seConservanLasActividadesEl' | t }}</li>
      </ul>

      <div class="modal-actions" footer>
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="submitting()"
          (click)="cancelled.emit()"
        >
          {{ 'courses.sectionDelete.cancelar' | t }}
        </generic-button>
        <generic-button
          type="button"
          variant="magenta"
          [disabled]="submitting()"
          [attr.aria-label]="'Confirmar baja de la sección ' + section().title"
          (click)="confirmed.emit()"
        >
          {{ submitting() ? 'Dando de baja...' : 'Dar de baja' }}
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
