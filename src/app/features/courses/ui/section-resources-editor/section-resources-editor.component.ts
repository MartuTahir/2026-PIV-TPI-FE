import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericImportButton,
  GenericInput,
  GenericModal,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CourseContent } from '../../data-access/course-content.models';

export interface ExternalContentFormValue {
  type: 'LINK' | 'VIDEO_EXTERNAL';
  title: string;
  externalUrl: string;
}

/** Presentational resource manager for a course section. */
@Component({
  selector: 'app-section-resources-editor',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericImportButton,
    GenericInput,
    GenericModal,
    GenericProgress,
    GenericSelect,
    GenericSpinner,
  ],
  template: `
    <section class="resources-editor" aria-labelledby="resources-title">
      <header>
        <h2 id="resources-title">Recursos de la sección</h2>
        <p>Publicá archivos, enlaces o videos externos para los estudiantes.</p>
      </header>

      @if (requestError()) {
        <generic-callout tone="danger" title="No se pudo completar la operación">
          <p>{{ requestError() }}</p>
        </generic-callout>
      }

      @if (uploading()) {
        <section class="upload-state" aria-live="polite" aria-busy="true">
          <generic-progress [value]="1" [max]="3" label="Publicando recurso" [showValue]="true" />
          <p>Estamos subiendo y confirmando el recurso. No cierres esta página.</p>
        </section>
      } @else {
        <section class="publish-panel" aria-labelledby="publish-title">
          <h3 id="publish-title">Agregar un recurso</h3>
          <generic-select
            label="Tipo de recurso"
            [options]="resourceTypeOptions"
            [value]="selectedType()"
            (valueChange)="setSelectedType($event)"
          />
          @if (selectedType() === 'FILE') {
            <generic-button variant="primary" (click)="fileModalOpen.set(true)">
              Elegir archivo
            </generic-button>
            <p class="hint">
              PDF, Word, Excel, PowerPoint, CSV, TXT, PNG, JPG o WEBP. Máximo 20 MB.
            </p>
          } @else {
            <generic-input label="Título" [value]="title()" (valueChange)="title.set($event)" />
            <generic-input
              label="URL"
              type="url"
              placeholder="https://..."
              [value]="externalUrl()"
              (valueChange)="externalUrl.set($event)"
            />
            <generic-button variant="primary" (click)="submitExternal()">
              Publicar recurso
            </generic-button>
          }
        </section>
      }

      <generic-modal
        [open]="fileModalOpen()"
        title="Subir archivo"
        subtitle="El archivo se publicará en esta sección."
        closeLabel="Cerrar selección de archivo"
        (openChange)="onFileModalOpenChange($event)"
      >
        <div class="file-picker-content">
          <generic-import-button
            label="Seleccionar archivo"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
            [multiple]="false"
            (filesSelected)="selectFiles($event)"
          />
          <p class="hint">PDF, Word, Excel, PowerPoint, CSV, TXT, PNG, JPG o WEBP. Máximo 20 MB.</p>
          @if (selectedFiles()[0]; as selectedFile) {
            <p class="selected-file" role="status">
              Archivo seleccionado:
              <strong>{{ selectedFile.name }}</strong>
            </p>
          }
        </div>
        <generic-button footer variant="ghost" type="button" (click)="closeFileModal()">
          Cancelar
        </generic-button>
        <generic-button
          footer
          variant="primary"
          type="button"
          [disabled]="selectedFiles().length !== 1"
          (click)="submitFile()"
        >
          Publicar archivo
        </generic-button>
      </generic-modal>

      <section
        class="list"
        aria-labelledby="published-resources-title"
        [attr.aria-busy]="loading()"
      >
        <h3 id="published-resources-title">Recursos publicados</h3>
        @if (loading()) {
          <div class="loading"><generic-spinner label="Cargando recursos de la sección..." /></div>
        } @else if (contents().length === 0) {
          <generic-empty-state
            title="Todavía no hay recursos"
            description="Cuando publiques un archivo, enlace o video, aparecerá aquí."
          />
        } @else {
          <ul>
            @for (content of contents(); track content.id) {
              <li>
                <div>
                  <strong>{{ content.title }}</strong>
                  <span>{{ contentTypeLabel(content.type) }} · {{ content.status }}</span>
                </div>
                <div class="resource-actions">
                  @if (content.external_url; as url) {
                    <a [href]="url" target="_blank" rel="noopener noreferrer">
                      Abrir
                      <span class="sr-only">{{ content.title }}</span>
                    </a>
                  }
                  <generic-button
                    variant="danger"
                    size="sm"
                    (click)="deleteRequested.emit(content.id)"
                  >
                    Eliminar
                  </generic-button>
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .resources-editor,
    .publish-panel,
    .list {
      display: grid;
      gap: 1rem;
    }
    .resources-editor {
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.75rem;
      background: var(--tpi-surface);
    }
    header h2,
    header p,
    h3,
    .hint,
    .upload-state p {
      margin: 0;
    }
    header p,
    .hint,
    .upload-state p,
    li span {
      color: var(--tpi-text-secondary);
    }
    .publish-panel,
    .upload-state {
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }
    .hint {
      font-size: 0.875rem;
    }
    .file-picker-content {
      display: grid;
      gap: 0.75rem;
    }
    .selected-file {
      margin: 0;
      overflow-wrap: anywhere;
      color: var(--tpi-text);
    }
    .loading {
      display: grid;
      min-height: 8rem;
      place-items: center;
    }
    ul {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.875rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }
    li div:first-child {
      display: grid;
      gap: 0.25rem;
      min-width: 0;
    }
    .resource-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    a {
      color: var(--tpi-primary);
      text-decoration: underline;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }
    @media (max-width: 40rem) {
      li {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourcesEditorComponent {
  readonly contents = input<readonly CourseContent[]>([]);
  readonly loading = input(false);
  readonly uploading = input(false);
  readonly requestError = input('');
  readonly fileSelected = output<File>();
  readonly externalSubmitted = output<ExternalContentFormValue>();
  readonly deleteRequested = output<string>();

  readonly fileModalOpen = signal(false);
  readonly selectedFiles = signal<File[]>([]);
  readonly selectedType = signal<'FILE' | 'LINK' | 'VIDEO_EXTERNAL'>('FILE');
  readonly title = signal('');
  readonly externalUrl = signal('');
  readonly resourceTypeOptions: GenericSelectOption[] = [
    { value: 'FILE', label: 'Archivo' },
    { value: 'LINK', label: 'Enlace' },
    { value: 'VIDEO_EXTERNAL', label: 'Video externo' },
  ];

  setSelectedType(value: string): void {
    if (value === 'FILE' || value === 'LINK' || value === 'VIDEO_EXTERNAL')
      this.selectedType.set(value);
  }

  closeFileModal(): void {
    this.fileModalOpen.set(false);
    this.selectedFiles.set([]);
  }

  onFileModalOpenChange(open: boolean): void {
    if (open) {
      this.fileModalOpen.set(true);
      return;
    }
    this.closeFileModal();
  }

  selectFiles(files: File[]): void {
    this.selectedFiles.set(files.slice(0, 1));
  }

  submitFile(): void {
    const [file] = this.selectedFiles();
    if (!file) return;
    this.fileSelected.emit(file);
    this.closeFileModal();
  }

  submitExternal(): void {
    const type = this.selectedType();
    if (type === 'FILE') return;
    this.externalSubmitted.emit({
      type,
      title: this.title().trim(),
      externalUrl: this.externalUrl().trim(),
    });
  }

  contentTypeLabel(type: CourseContent['type']): string {
    return type === 'FILE' ? 'Archivo' : type === 'LINK' ? 'Enlace' : 'Video externo';
  }
}
