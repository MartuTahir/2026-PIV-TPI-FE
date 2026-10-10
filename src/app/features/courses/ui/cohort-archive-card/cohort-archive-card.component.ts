import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericIcon,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CohortStatus } from '../../data-access/course-cohort.models';

/**
 * Archive action of a Course Cohort (US-06): lists the requirements and asks for
 * confirmation. While the course has not ended yet, the confirmation also asks
 * the user to acknowledge it (CA5) before the archive can be sent.
 */
@Component({
  selector: 'app-cohort-archive-card',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericIcon,
    GenericModal,
    GenericSpinner,
    OverlayFocusDirective,
  ],
  template: `
    <article class="archive-card">
      <div class="card-copy">
        <div class="card-title">
          <generic-icon name="lock" [size]="20" label="Archivado" />
          <h3>Archivado</h3>
        </div>
        <p>
          Archivar cierra formalmente la cursada: la cohorte queda en solo lectura y se conservan
          sus resultados académicos. No se puede deshacer desde la interfaz.
        </p>

        <ul class="requirements" aria-label="Requisitos para archivar la cohorte">
          <li>La cohorte debe estar activa.</li>
          <li>No puede haber solicitudes de matrícula pendientes.</li>
          <li>Todos los alumnos deben tener su situación académica final.</li>
          <li>Todos deben haber entregado los cuestionarios bloqueantes.</li>
          <li>No puede haber desafíos abiertos en el Motor de Desafíos.</li>
        </ul>
      </div>

      <div class="card-action">
        <generic-button
          variant="danger"
          [disabled]="archiveDisabled()"
          aria-label="Archivar cohorte"
          (click)="openConfirmation()"
        >
          Archivar cohorte
        </generic-button>

        @if (status() === 'ARCHIVED') {
          <span class="action-hint">La cohorte ya está archivada.</span>
        } @else if (!canWrite()) {
          <span class="action-hint">
            Solo un Gestor o un profesor con permiso de escritura puede archivar.
          </span>
        } @else if (status() !== 'ACTIVE') {
          <span class="action-hint">Solo se puede archivar una cohorte activa.</span>
        }
      </div>
    </article>

    <generic-modal
      [(open)]="confirmationOpen"
      title="Archivar cohorte"
      [subtitle]="trimmedName()"
      tone="danger"
      size="md"
      [dismissable]="!archiving()"
      closeLabel="Cerrar confirmación"
    >
      @if (endsInFuture()) {
        <generic-callout tone="gold" title="La cursada todavía no terminó">
          <p>{{ earlyArchiveWarning() }}</p>
        </generic-callout>
        <generic-checkbox
          class="early-ack"
          label="Entiendo que la cursada todavía no terminó y quiero archivarla igual"
          [(checked)]="earlyArchiveAcknowledged"
          [disabled]="archiving()"
        />
      }

      <p class="modal-message">{{ confirmationQuestion() }} La cohorte quedará en solo lectura.</p>

      <div footer class="modal-actions">
        <generic-button variant="ghost" [disabled]="archiving()" (click)="closeConfirmation()">
          Cancelar
        </generic-button>
        <generic-button
          variant="danger"
          [disabled]="confirmDisabled()"
          aria-label="Confirmar archivado"
          (click)="archive.emit()"
        >
          @if (archiving()) {
            <span class="loading-label">
              <generic-spinner size="sm" label="Archivando cohorte" />
              Archivando...
            </span>
          } @else {
            Confirmar archivado
          }
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    :host {
      display: block;
    }

    h3,
    p {
      margin: 0;
    }

    .archive-card,
    .card-title,
    .card-action,
    .modal-actions,
    .loading-label {
      display: flex;
      align-items: center;
    }

    .archive-card {
      justify-content: space-between;
      gap: 2rem;
      padding: 1.5rem;
      border: 1px solid var(--border-subtle, #333);
      border-radius: 10px;
      background: var(--bg-surface, #1e2024);
    }

    .card-copy {
      max-width: 45rem;
    }

    .card-title {
      gap: 0.6rem;
      margin-bottom: 0.6rem;
    }

    .card-title h3 {
      font-size: 1.1rem;
    }

    .requirements {
      display: grid;
      gap: 0.4rem;
      margin: 1rem 0 0;
      padding-left: 1.25rem;
      color: var(--text-primary, #fff);
    }

    .card-action {
      flex-direction: column;
      align-items: flex-end;
      gap: 0.5rem;
      flex-shrink: 0;
    }

    .action-hint {
      max-width: 16rem;
      font-size: 0.8rem;
      text-align: right;
      color: var(--text-muted, #9ca3af);
    }

    .early-ack {
      display: block;
      margin: 0.75rem 0 1rem;
    }

    .modal-message {
      line-height: 1.5;
    }

    .modal-actions {
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .loading-label {
      gap: 0.5rem;
    }

    @media (max-width: 46rem) {
      .archive-card {
        align-items: stretch;
        flex-direction: column;
      }

      .card-action {
        align-items: stretch;
      }

      .action-hint {
        max-width: none;
        text-align: left;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortArchiveCardComponent {
  /** Current lifecycle status of the cohort. */
  readonly status = input.required<CohortStatus>();
  /** Name shown in the confirmation; the backend may send it as null. */
  readonly cohortName = input<string | null | undefined>('');
  /** Course end date (`YYYY-MM-DD`). */
  readonly endDate = input('');
  /** Whether the course has not ended yet, which requires an extra acknowledgement. */
  readonly endsInFuture = input(false);
  /** Whether the user can archive (GESTOR or professor with write access). */
  readonly canWrite = input(false);
  /** Whether the archive request is in flight. */
  readonly archiving = input(false);
  /** Whether the confirmation modal is open. */
  readonly confirmationOpen = model(false);

  /** Emitted when the user confirms the archive. */
  readonly archive = output<void>();

  readonly earlyArchiveAcknowledged = signal(false);

  readonly archiveDisabled = computed(
    () => this.status() !== 'ACTIVE' || !this.canWrite() || this.archiving(),
  );
  readonly confirmDisabled = computed(
    () => this.archiving() || (this.endsInFuture() && !this.earlyArchiveAcknowledged()),
  );
  readonly trimmedName = computed(() => (this.cohortName() ?? '').trim());
  readonly confirmationQuestion = computed(() => {
    const name = this.trimmedName();
    return name
      ? `¿Confirmás que querés archivar «${name}»?`
      : '¿Confirmás que querés archivar esta cohorte?';
  });
  readonly earlyArchiveWarning = computed(
    () =>
      `La fecha de fin es el ${this.endDateLabel()}. Si archivás ahora, la cohorte se cierra antes de tiempo.`,
  );
  readonly endDateLabel = computed(() => {
    const [year, month, day] = this.endDate().split('-');
    return year && month && day ? `${day}/${month}/${year}` : this.endDate();
  });

  openConfirmation(): void {
    if (this.archiveDisabled()) return;
    this.earlyArchiveAcknowledged.set(false);
    this.confirmationOpen.set(true);
  }

  closeConfirmation(): void {
    if (!this.archiving()) {
      this.confirmationOpen.set(false);
    }
  }
}
