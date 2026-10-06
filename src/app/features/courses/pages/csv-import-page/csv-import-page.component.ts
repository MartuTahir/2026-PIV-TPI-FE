import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CsvImportResult, CSV_TEMPLATE_FILE_NAME } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportSummaryComponent } from '../../ui/csv-import-summary/csv-import-summary.component';

/**
 * Container page for the CSV roster import workflow: downloads the template
 * and sends the completed CSV file to the backend for a specific cohort.
 */
@Component({
  selector: 'app-csv-import-page',
  standalone: true,
  imports: [CsvImportPanelComponent, CsvImportSummaryComponent, GenericButton, GenericCallout],
  template: `
    <section class="import-page">
      <span class="pixel tl" aria-hidden="true"></span>
      <span class="pixel tr" aria-hidden="true"></span>
      <span class="pixel bl" aria-hidden="true"></span>
      <span class="pixel br" aria-hidden="true"></span>

      <header class="page-header">
        <div class="page-titles">
          <h1>Importar padrón CSV</h1>
          <p>Desde acá podés descargar la plantilla y enviar el padrón completado al sistema.</p>
        </div>
        <generic-button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Cerrar ventana de importación de padrones"
          (click)="closeWindow()"
        >
          Cerrar
        </generic-button>
      </header>

      @if (isReadOnly()) {
        <generic-callout tone="neutral" title="Acceso de solo lectura">
          <p>Tenés permisos de solo lectura en esta cohorte. No podés importar nuevos padrones.</p>
        </generic-callout>
      }

      <app-csv-import-panel
        [submitting]="isBusy() || isReadOnly()"
        [addingEmail]="isAddingEmail()"
        [errorMessage]="errorMessage()"
        [successMessage]="successMessage()"
        (downloadTemplate)="downloadTemplate()"
        (uploadFile)="submitRoster($event)"
        (addEmail)="addSingleEmail($event)"
      />

      @if (importResult(); as result) {
        <app-csv-import-summary
          [result]="result"
          [open]="isSummaryOpen()"
          (openChange)="isSummaryOpen.set($event)"
          (closed)="closeSummary()"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .import-page {
      position: relative;
      display: grid;
      gap: 1.5rem;
      max-width: 56rem;
      margin: 0 auto;
      padding: 2rem 2.25rem;
      background: var(--surface-card, #232220);
      border: 2px solid var(--border-panel, #5c5549);
      box-shadow: 0 16px 36px var(--shadow-modal, rgba(0, 0, 0, 0.45));
    }

    .pixel {
      position: absolute;
      width: 6px;
      height: 6px;
      background: var(--accent-primary, #62ddbd);
      pointer-events: none;
    }

    .pixel.tl {
      top: -3px;
      left: -3px;
    }

    .pixel.tr {
      top: -3px;
      right: -3px;
    }

    .pixel.bl {
      bottom: -3px;
      left: -3px;
    }

    .pixel.br {
      bottom: -3px;
      right: -3px;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, #3d372e);
    }

    .page-titles h1 {
      margin: 0 0 0.35rem;
      font-family: var(--font-retro, monospace);
      font-size: 1.5rem;
      color: var(--text-primary, #fbf7ee);
    }

    .page-titles p {
      margin: 0;
      font-size: 0.9375rem;
      color: var(--text-muted, #b3aba0);
    }

    @media (max-width: 40rem) {
      :host {
        padding: 1rem;
      }

      .import-page {
        padding: 1.25rem 1rem;
      }

      .page-header {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CsvImportPageComponent {
  private readonly service = inject(CsvImportService);
  private readonly router = inject(Router);
  private readonly persistBlob = inject(BLOB_SAVER);
  private readonly cohortFacade = inject(CohortContextFacade);

  /** Cohort identifier resolved from route parameter. */
  readonly cohortId = input<string>();

  /** Whether the authenticated professor is restricted to read-only mode in this cohort. */
  readonly isReadOnly = this.cohortFacade.isReadOnly;

  /** True while a download or an upload request is in flight. */
  readonly isBusy = signal(false);

  /** True while the single-email addition request is in flight. */
  readonly isAddingEmail = signal(false);

  /** Error message shown when the download or the import fails. */
  readonly errorMessage = signal('');

  /** Success message shown after a completed import. */
  readonly successMessage = signal('');

  /** Last import result, used to feed the summary modal. */
  readonly importResult = signal<CsvImportResult | null>(null);

  /** Whether the import summary modal is visible. */
  readonly isSummaryOpen = signal(false);

  private get effectiveCohortId(): string {
    return this.cohortId() ?? this.cohortFacade.cohort()?.id ?? '';
  }

  downloadTemplate(): void {
    const id = this.effectiveCohortId;
    if (!id) {
      this.errorMessage.set('No se encontró el identificador de la cohorte.');
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.isBusy.set(true);

    this.service
      .downloadTemplate(id)
      .pipe(finalize(() => this.isBusy.set(false)))
      .subscribe({
        next: blob =>
          this.persistBlob(blob, id ? `plantilla-padron-${id}.csv` : CSV_TEMPLATE_FILE_NAME),
        error: (error: unknown) => {
          if (error instanceof ApiError) {
            this.errorMessage.set(error.problem.detail || error.problem.title);
          } else if (error instanceof Error) {
            this.errorMessage.set(error.message || 'No se pudo descargar la plantilla.');
          } else {
            this.errorMessage.set('No se pudo descargar la plantilla.');
          }
        },
      });
  }

  submitRoster(file: File): void {
    const id = this.effectiveCohortId;
    if (!id) {
      this.errorMessage.set('No se encontró el identificador de la cohorte.');
      return;
    }
    if (this.isReadOnly()) {
      this.errorMessage.set('No tenés permisos de edición para importar alumnos en esta cohorte.');
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.isBusy.set(true);

    this.service
      .importRoster(id, file)
      .pipe(finalize(() => this.isBusy.set(false)))
      .subscribe({
        next: result => {
          this.importResult.set(result);
          this.isSummaryOpen.set(true);
          this.successMessage.set(
            `Se procesaron ${result.processedCount} filas (${result.addedCount} agregadas).`,
          );
        },
        error: (error: unknown) => {
          if (error instanceof ApiError) {
            this.errorMessage.set(error.problem.detail || error.problem.title);
          } else if (error instanceof Error) {
            this.errorMessage.set(error.message || 'No se pudo enviar el padrón.');
          } else {
            this.errorMessage.set('No se pudo enviar el padrón.');
          }
        },
      });
  }

  /** Hides the import summary modal. */
  closeSummary(): void {
    this.isSummaryOpen.set(false);
  }

  /** Adds one email to the roster; an already present email is reported as duplicate. */
  addSingleEmail(email: string): void {
    const id = this.effectiveCohortId;
    if (!id) {
      this.errorMessage.set('No se encontró el identificador de la cohorte.');
      return;
    }
    if (this.isReadOnly()) {
      this.errorMessage.set('No tenés permisos de edición para agregar alumnos en esta cohorte.');
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.isAddingEmail.set(true);

    this.service
      .addRosterEntry(id, email)
      .pipe(finalize(() => this.isAddingEmail.set(false)))
      .subscribe({
        next: () => {
          this.successMessage.set(
            `Se agregó ${email} al padrón. Si la cohorte está activa, la invitación sale enseguida.`,
          );
        },
        error: (error: unknown) => {
          if (error instanceof ApiError && error.problem.status === 409) {
            this.errorMessage.set('Ese mail ya está en el padrón de la cohorte.');
            return;
          }
          if (error instanceof ApiError) {
            this.errorMessage.set(error.problem.detail || error.problem.title);
          } else if (error instanceof Error) {
            this.errorMessage.set(error.message || 'No se pudo agregar el mail al padrón.');
          } else {
            this.errorMessage.set('No se pudo agregar el mail al padrón.');
          }
        },
      });
  }

  /** Closes the import window navigating back to the cohort roster or course list. */
  closeWindow(): void {
    const id = this.effectiveCohortId;
    if (id) {
      void this.router.navigate(['/courses', id, 'roster']);
    } else {
      void this.router.navigate(['/courses']);
    }
  }
}
