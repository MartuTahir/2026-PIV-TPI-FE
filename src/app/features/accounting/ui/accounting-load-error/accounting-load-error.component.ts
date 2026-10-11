import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import type {
  AccountingLoadError,
  AccountingLoadErrorKind,
} from '../../data-access/accounting-error';

/** What the student reads for each kind of failure, and whether retrying can help. */
const COPY: Record<
  AccountingLoadErrorKind,
  { title: string; description: string; retry: boolean }
> = {
  'no-account': {
    title: 'Todavía no tenés cuenta en este curso',
    description: 'Se crea cuando Cursos confirma tu matrícula. Probá de nuevo en un rato.',
    retry: true,
  },
  forbidden: {
    title: 'No podés ver esta economía',
    description: 'Esta sección es solo para los alumnos del curso.',
    retry: false,
  },
  unavailable: {
    title: 'El servicio no está disponible',
    description: 'No pudimos comunicarnos con el servidor. Volvé a intentarlo en unos segundos.',
    retry: true,
  },
  unknown: {
    title: 'No pudimos cargar tu economía',
    description: 'Ocurrió un error inesperado. Volvé a intentarlo en unos segundos.',
    retry: true,
  },
};

/**
 * Failed read of the economy page: a translated explanation of the failure, a retry when
 * it can help and the request id, so the team can find the case in the Accounting logs.
 * It never shows the backend message.
 */
@Component({
  selector: 'app-accounting-load-error',
  imports: [GenericButton, GenericEmptyState],
  template: `
    <generic-empty-state [title]="copy().title" [description]="copy().description">
      @if (copy().retry) {
        <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
          Reintentar
        </generic-button>
      }
    </generic-empty-state>
    @if (error().requestId; as requestId) {
      <p class="reference">
        Código de referencia:
        <code>{{ requestId }}</code>
      </p>
    }
  `,
  styleUrl: './accounting-load-error.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingLoadErrorComponent {
  readonly error = input.required<AccountingLoadError>();
  readonly retry = output<void>();

  protected readonly copy = computed(() => COPY[this.error().kind]);
}
