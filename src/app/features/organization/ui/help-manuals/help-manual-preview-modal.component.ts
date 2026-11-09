import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { GenericButton, GenericCallout, GenericModal, GenericSkeleton } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { formatFileSize } from '../../data-access/help-manuals.models';

/**
 * Vista previa de un PDF dentro de la pantalla de manuales de ayuda.
 *
 * Recibe una fuente de PDF (una URL) y la renderiza con el visor nativo del
 * navegador, que ya trae paginación y zoom. La fuente puede ser:
 * - una URL de objeto del navegador (`blob:`) del archivo elegido al subir, que
 *   no necesita backend; o
 * - una URL de objeto del PDF de un manual ya guardado, que la pantalla pide con
 *   `GET /help/manuals/{id}/file`.
 *
 * Mientras la pantalla pide el archivo muestra un indicador de carga, y si el pedido falla
 * muestra el mensaje recibido; sin fuente ni error, el estado "vista previa no disponible".
 *
 * El foco queda atrapado mientras está abierto y vuelve al botón que lo abrió al
 * cerrarse (`OverlayFocusDirective`); cierra con el botón de cerrar, Escape o clic
 * en el fondo. Al cerrarse, y cuando la fuente cambia, se revoca la URL de objeto
 * para no fugar memoria del navegador.
 */
@Component({
  selector: 'app-help-manual-preview-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericSkeleton,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './help-manual-preview-modal.component.html',
  styleUrl: './help-manual-preview-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpManualPreviewModalComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly i18n = inject(I18nPort);

  /** URL de la fuente del PDF. `null` mientras no hay fuente para mostrar. */
  readonly pdfSource = input<string | null>(null);
  /** Nombre del archivo: encabezado del diálogo y nombre accesible del iframe. */
  readonly fileName = input<string>('');
  /** Audiencia y su código técnico, mostrados como meta bajo el título. */
  readonly audience = input<string>('');
  readonly audienceCode = input<string>('');
  readonly fileSize = input<number | null>(null);
  /** `true` mientras la pantalla pide el PDF de un manual guardado. */
  readonly loading = input<boolean>(false);
  /** Mensaje del fallo al pedir el PDF; vacío cuando no hubo fallo. */
  readonly errorMessage = input<string>('');
  /** Estado abierto/cerrado del diálogo (vinculado desde la pantalla). */
  readonly open = model<boolean>(false);

  /** La fuente que el visor está mostrando realmente; se revoca al cerrarse o cambiar. */
  private currentSource: string | null = null;

  constructor() {
    effect(() => {
      const open = this.open();
      const next = this.pdfSource();
      if (next !== this.currentSource) {
        if (this.currentSource) URL.revokeObjectURL(this.currentSource);
        this.currentSource = next;
      }
      if (!open && this.currentSource) {
        URL.revokeObjectURL(this.currentSource);
        this.currentSource = null;
      }
    });
  }

  readonly safeSource = computed<SafeResourceUrl | null>(() => {
    const source = this.pdfSource();
    return source ? this.sanitizer.bypassSecurityTrustResourceUrl(source) : null;
  });

  /** Tamaño del archivo formateado para el meta, o null cuando no hay archivo. */
  readonly formattedSize = computed(() => formatFileSize(this.fileSize()));

  readonly previewTitle = computed(() =>
    this.i18n.t('organization.helpManuals.preview.title', { fileName: this.fileName() }),
  );
}
