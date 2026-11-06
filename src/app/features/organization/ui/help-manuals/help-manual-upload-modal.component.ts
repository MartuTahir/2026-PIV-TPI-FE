import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericImportButton,
  GenericModal,
  GenericSelect,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  HelpManual,
  HelpManualAudience,
  HELP_MANUAL_AUDIENCES,
  UploadHelpManualRequest,
  validateHelpManualFile,
} from '../../data-access/help-manuals.models';

/**
 * Diálogo "Subir nueva versión" de un manual de ayuda.
 *
 * Recibe la audiencia preseleccionada (la de la fila desde la que se abrió), el
 * manual vigente de esa audiencia para el texto informativo, y el estado de subida
 * y el error (si los hay), que la pantalla administra. Valida tipo y tamaño del PDF
 * en el cliente antes de emitir la subida; mientras sube e indexa, el botón de subir
 * queda en estado de carga y el diálogo no se puede cerrar.
 *
 * El foco queda atrapado mientras está abierto y vuelve al botón que lo abrió al
 * cerrarse (`OverlayFocusDirective`); cierra con el botón de cerrar, Escape o clic
 * en el fondo cuando no hay una subida en curso.
 */
@Component({
  selector: 'app-help-manual-upload-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericImportButton,
    GenericModal,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './help-manual-upload-modal.component.html',
  styleUrl: './help-manual-upload-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpManualUploadModalComponent {
  private readonly i18n = inject(I18nPort);

  /** Estado abierto/cerrado del diálogo (vinculado desde la pantalla). */
  readonly open = model<boolean>(false);
  /** Audiencia con la que se abre el diálogo; el operador puede cambiarla. */
  readonly audience = input.required<HelpManualAudience>();
  /** Manual vigente de esa audiencia, para el texto informativo. */
  readonly manual = input<HelpManual | null>(null);
  /** Mientras se sube e indexa: botón deshabilitado y diálogo sin salida. */
  readonly uploading = input<boolean>(false);
  /** Error de subida ya mapeado a texto de usuario, o null. */
  readonly uploadError = input<string | null>(null);

  /** Emite la petición de subida (archivo + audiencia). */
  readonly uploadRequested = output<UploadHelpManualRequest>();
  /** Emite el archivo elegido para previsualizarlo con el visor de la pantalla 2. */
  readonly previewRequested = output<File>();

  readonly selectedAudience = signal<HelpManualAudience>('STUDENT');
  readonly selectedFile = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly dragging = signal(false);

  readonly audienceOptions = computed<GenericSelectOption[]>(() =>
    HELP_MANUAL_AUDIENCES.map(audience => ({
      value: audience,
      label: `${this.audienceDisplayName(audience)} (${audience})`,
    })),
  );

  constructor() {
    // Cada vez que se abre el diálogo para otra audiencia, el selector la refleja.
    effect(() => {
      this.selectedAudience.set(this.audience());
    });
  }

  /** Etiqueta traducida de una audiencia, para el selector y los avisos. */
  audienceDisplayName(audience: HelpManualAudience): string {
    return this.i18n.t(`organization.helpManuals.audience.${audience}.name`);
  }

  /** Elegir audiencia: se revalida el archivo ya elegido contra la nueva audiencia. */
  onAudienceChange(audience: string): void {
    this.selectedAudience.set(audience as HelpManualAudience);
  }

  /** Arrastrar sobre la zona de soltar. */
  onDragOver(event: Event): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  /** Salir de la zona de soltar. */
  onDragLeave(): void {
    this.dragging.set(false);
  }

  /** Soltar uno o más archivos: se toma el primero y se valida. */
  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const files = event.dataTransfer?.files;
    if (files?.length) this.pickFile(files[0]);
  }

  /** Elige un archivo desde el selector nativo. */
  pickFiles(files: File[]): void {
    if (files.length) this.pickFile(files[0]);
  }

  /** Valida y guarda el archivo elegido, limpiando errores previos. */
  private pickFile(file: File): void {
    this.fileError.set(null);
    const validation = validateHelpManualFile(file);
    if (validation.ok) {
      this.selectedFile.set(file);
    } else {
      this.selectedFile.set(null);
      this.fileError.set(
        validation.reason === 'size'
          ? this.i18n.t('organization.helpManuals.upload.file.errors.tooLarge')
          : this.i18n.t('organization.helpManuals.upload.file.errors.invalidType'),
      );
    }
  }

  /** Descarta el archivo elegido y vuelve al estado inicial. */
  chooseAnother(): void {
    this.selectedFile.set(null);
    this.fileError.set(null);
  }

  /** Abre la vista previa del archivo elegido con el visor de la pantalla 2. */
  previewSelected(): void {
    const file = this.selectedFile();
    if (file) this.previewRequested.emit(file);
  }

  /** Nombre y tamaño del archivo elegido, o null cuando no lo hay. */
  readonly chosenFile = computed(() => {
    const file = this.selectedFile();
    return file ? { name: file.name, size: formatFileSize(file.size) } : null;
  });

  /** Etiqueta del botón de elegir archivo. */
  readonly chooseLabel = computed(() =>
    this.selectedFile()
      ? this.i18n.t('organization.helpManuals.upload.file.chooseAnother')
      : this.i18n.t('organization.helpManuals.upload.file.dropzone'),
  );

  /** Texto informativo: el sistema asigna la versión y la actual sigue respondiendo. */
  readonly currentKeepsWorking = computed(() =>
    this.i18n.t('organization.helpManuals.upload.info.currentKeepsWorking', {
      audience: this.audienceDisplayName(this.selectedAudience()),
    }),
  );

  /** Valida el archivo y emite la petición de subida a la pantalla. */
  upload(): void {
    const file = this.selectedFile();
    if (!file) return;
    const validation = validateHelpManualFile(file);
    if (!validation.ok) {
      this.fileError.set(
        validation.reason === 'size'
          ? this.i18n.t('organization.helpManuals.upload.file.errors.tooLarge')
          : this.i18n.t('organization.helpManuals.upload.file.errors.invalidType'),
      );
      return;
    }
    this.fileError.set(null);
    this.uploadRequested.emit({ file, audience: this.selectedAudience() });
  }
}

/** Formatea una cantidad de bytes para leerla en pantalla (B, KB o MB). */
function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
