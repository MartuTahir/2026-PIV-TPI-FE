import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  DestroyRef,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericConfirmModal,
  GenericDropdown,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
} from '@2026-p4-fe/ui';
import type { GenericMenuItem, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { errorCodeMessage, userErrorMessage } from '../../../../core/http';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import {
  HelpManual,
  HelpManualAudience,
  HELP_MANUAL_AUDIENCES,
  formatFileSize,
} from '../../data-access/help-manuals.models';
import { HelpManualsService } from '../../data-access/help-manuals.service';
import { HelpManualUploadModalComponent } from '../../ui/help-manuals/help-manual-upload-modal.component';
import { HelpManualPreviewModalComponent } from '../../ui/help-manuals/help-manual-preview-modal.component';

/**
 * Pantalla de administración de manuales de ayuda del chatbot (`/platform/help-manuals`).
 * Catálogo global: un manual por audiencia (Alumnos, Docentes, Gestores, Administradores),
 * sin pertenencia a organización. Solo la usa PLATFORM_SUPER_ADMIN.
 *
 * Siempre muestra las cuatro filas fijas, una por audiencia, con su versión, estado y
 * archivo. Las acciones por fila son vista previa, actualizar y borrar (solo un intento fallido). Mientras
 * alguna fila está indexando, la lista se refresca periódicamente hasta que termine.
 */
// ui-review: son 4 filas fijas, una por audiencia: no hay cambio de vista (UI-070) ni listado que centrar (UI-071)
@Component({
  selector: 'app-help-manuals-page',
  standalone: true,
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericConfirmModal,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericDropdown,
    GenericBadge,
    HelpManualPreviewModalComponent,
    HelpManualUploadModalComponent,
    PageComponent,
    TPipe,
  ],
  templateUrl: './help-manuals-page.component.html',
  styleUrl: './help-manuals-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpManualsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly service = inject(HelpManualsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Lectura declarativa del catálogo; la pantalla muestra sus fallos, así que es callada. */
  protected readonly manualsResource = this.service.manuals();
  protected readonly manuals = computed(() =>
    this.manualsResource.hasValue() ? this.manualsResource.value() : [],
  );
  protected readonly loading = this.manualsResource.isLoading();

  /** Mensaje del fallo de lectura, traducido; la pantalla lo muestra en su estado de error. */
  protected readonly listErrorMessage = computed(() => {
    const error = this.manualsResource.error();
    if (!error) return '';
    return userErrorMessage(
      error,
      this.i18n,
      this.i18n.t('organization.helpManuals.empty.description'),
    );
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'audience', header: this.i18n.t('organization.helpManuals.table.audience') },
    {
      key: 'version',
      header: this.i18n.t('organization.helpManuals.table.version'),
      align: 'center',
    },
    {
      key: 'status',
      header: this.i18n.t('organization.helpManuals.table.status'),
      align: 'center',
    },
    { key: 'file', header: this.i18n.t('organization.helpManuals.table.file') },
    {
      key: 'actions',
      header: this.i18n.t('organization.helpManuals.table.actions'),
      align: 'right',
    },
  ]);

  /** Cuatro filas fijas, una por audiencia, siempre en el mismo orden. */
  protected readonly rows = computed<GenericTableRow[]>(() =>
    HELP_MANUAL_AUDIENCES.map(audience => this.rowFor(audience)),
  );

  /** Mientras al menos una fila indexa, la lista se vuelve a leer cada cierto tiempo. */
  private pollingInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      if (this.rows().some(row => row['indexing'] === true)) this.ensurePolling();
      else this.stopPolling();
    });
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  /** Nombre visible de una audiencia, para celdas, menús y avisos. */
  audienceName(audience: HelpManualAudience): string {
    return this.i18n.t(`organization.helpManuals.audience.${audience}.name`);
  }

  /** El manual de una fila, cuando lo tiene (cualquier estado). */
  manualForRow(row: GenericTableRow): HelpManual | null {
    const audience = row['audience'] as HelpManualAudience;
    const ofAudience = this.manuals().filter(manual => manual.audience === audience);
    return (
      ofAudience.find(manual => manual.status === 'ACTIVE') ??
      ofAudience.find(manual => manual.status === 'INDEXING') ??
      ofAudience.find(manual => manual.status === 'FAILED') ??
      null
    );
  }

  /** El intento fallido de una fila: es el único manual que el backend deja borrar. */
  failedForRow(row: GenericTableRow): HelpManual | null {
    const audience = row['audience'] as HelpManualAudience;
    return this.manuals().find(m => m.audience === audience && m.status === 'FAILED') ?? null;
  }

  /** Etiqueta accesible del menú de acciones de una fila. */
  menuLabel(row: GenericTableRow): string {
    return this.i18n.t('organization.helpManuals.actions.menu', {
      audience: this.audienceName(row['audience'] as HelpManualAudience),
    });
  }

  /** Opciones del menú de tres puntíos de una fila. */
  menuItems(row: GenericTableRow): GenericMenuItem[] {
    const disabled = row['indexing'] === true;
    const items: GenericMenuItem[] = [];
    if (this.manualForRow(row)) {
      items.push({
        id: 'update',
        label: this.i18n.t('organization.helpManuals.actions.update'),
        disabled,
      });
    }
    const failed = this.failedForRow(row);
    if (failed) {
      items.push({
        id: 'discard',
        label: this.i18n.t('organization.helpManuals.actions.discard'),
        danger: true,
        disabled,
      });
    }
    return items;
  }

  /** Elige una acción del menú de una fila. */
  runMenu(row: GenericTableRow, item: GenericMenuItem): void {
    const manual = this.manualForRow(row);
    if (item.id === 'update') {
      this.openUpload(manual);
    } else if (item.id === 'discard') {
      const failed = this.failedForRow(row);
      if (failed) this.discard(failed);
    }
  }

  private rowFor(audience: HelpManualAudience): GenericTableRow {
    const ofAudience = this.manuals().filter(m => m.audience === audience);
    const active = ofAudience.find(m => m.status === 'ACTIVE') ?? null;
    const indexing = ofAudience.find(m => m.status === 'INDEXING') ?? null;
    const failed = ofAudience.find(m => m.status === 'FAILED') ?? null;
    const manual = active ?? indexing ?? failed;
    const file = active?.file ?? indexing?.file ?? failed?.file ?? null;
    const status = active
      ? {
          label: this.i18n.t('organization.helpManuals.status.active'),
          tone: 'success',
          hint: failed?.failureReason ?? null,
        }
      : indexing
        ? {
            label: this.i18n.t('organization.helpManuals.status.indexing'),
            tone: 'secondary',
            hint: null,
          }
        : {
            label: this.i18n.t('organization.helpManuals.status.none'),
            tone: 'neutral',
            hint: failed?.failureReason ?? null,
          };

    return {
      audience,
      audienceName: this.audienceName(audience),
      audienceCode: audience,
      version: active?.version ?? '—',
      statusLabel: status.label,
      statusTone: status.tone,
      failureHint: status.hint,
      fileName: file ? file.name : this.i18n.t('organization.helpManuals.file.none'),
      fileSize: file ? formatFileSize(file.size) : null,
      hasFile: !!file,
      failed: !!failed,
      fileManualId: (active ?? indexing ?? failed)?.id ?? null,
      indexing: !!indexing,
      id: manual?.id ?? audience,
    };
  }

  /** Abre la vista previa del PDF guardado de una fila, pidiéndolo al backend como blob. */
  openPreview(row: GenericTableRow): void {
    const id = row['fileManualId'] as string | null;
    this.previewFileName.set(row['fileName'] as string);
    this.previewAudience.set(row['audienceName'] as string);
    this.previewAudienceCode.set(row['audienceCode'] as string);
    this.previewFileSize.set(row['fileSize'] as number | null);
    this.previewSource.set(null);
    this.previewError.set('');
    this.previewOpen.set(true);
    if (!id) return;

    const request = ++this.previewRequest;
    this.previewLoading.set(true);
    this.service.file(id).subscribe({
      next: blob => {
        if (request !== this.previewRequest) return;
        this.previewLoading.set(false);
        // Si el diálogo ya se cerró, no queda nadie que revoque la URL: no se crea.
        if (this.previewOpen()) this.previewSource.set(URL.createObjectURL(blob));
      },
      error: error => {
        if (request !== this.previewRequest) return;
        this.previewLoading.set(false);
        this.previewError.set(this.mapPreviewError(error));
        if (httpStatusOf(error) === 404) this.manualsResource.reload();
      },
    });
  }

  /** Vuelve a subir el manual de una fila cuyo último intento falló. */
  reupload(row: GenericTableRow): void {
    this.openUpload(this.manualForRow(row));
  }

  /** Abre el diálogo de subida con la audiencia de la fila preseleccionada. */
  openUpload(manual: HelpManual | null): void {
    this.uploadAudience.set(manual ? manual.audience : 'STUDENT');
    this.uploadManual.set(manual ?? null);
    this.uploadError.set(null);
    this.uploadOpen.set(true);
  }

  /** Pide descartar un intento fallido, con su diálogo de confirmación. */
  discard(manual: HelpManual): void {
    this.discardTarget.set(manual);
    this.discardOpen.set(true);
  }

  /** Reintenta la lectura de la lista tras un fallo. */
  retry(): void {
    this.manualsResource.reload();
  }

  // ── Diálogo de subida ──────────────────────────────────────────────

  protected readonly uploadOpen = signal(false);
  protected readonly uploadAudience = signal<HelpManualAudience>('STUDENT');
  protected readonly uploadManual = signal<HelpManual | null>(null);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<string | null>(null);

  protected readonly discardTitle = computed(() => {
    const manual = this.discardTarget();
    return manual
      ? this.i18n.t('organization.helpManuals.discard.title', {
          audience: this.audienceName(manual.audience),
        })
      : '';
  });

  /** Antes de publicar se confirma archivo y audiencia: el servicio no puede validarlo. */
  protected readonly confirmUploadOpen = signal(false);
  protected readonly pendingUpload = signal<{ file: File; audience: HelpManualAudience } | null>(
    null,
  );
  protected readonly confirmUploadMessage = computed(() => {
    const pending = this.pendingUpload();
    if (!pending) return '';
    const replaces = this.manuals().some(
      m => m.audience === pending.audience && m.status === 'ACTIVE',
    );
    return this.i18n.t(
      replaces
        ? 'organization.helpManuals.upload.confirm.messageReplace'
        : 'organization.helpManuals.upload.confirm.messageNew',
      { file: pending.file.name, audience: this.audienceName(pending.audience) },
    );
  });

  protected onUploadRequested(request: { file: File; audience: HelpManualAudience }): void {
    this.pendingUpload.set(request);
    this.confirmUploadOpen.set(true);
  }

  protected confirmUpload(): void {
    const request = this.pendingUpload();
    this.confirmUploadOpen.set(false);
    this.pendingUpload.set(null);
    if (request) this.upload(request);
  }

  private upload(request: { file: File; audience: HelpManualAudience }): void {
    this.uploading.set(true);
    this.uploadError.set(null);
    this.service.upload(request).subscribe({
      next: () => {
        this.uploading.set(false);
        this.uploadOpen.set(false);
        this.uploadAudience.set('STUDENT');
        this.uploadManual.set(null);
        this.toast.success(
          this.i18n.t('organization.helpManuals.upload.toast.success', {
            audience: this.audienceName(request.audience),
          }),
        );
        this.manualsResource.reload();
      },
      error: error => {
        this.uploading.set(false);
        this.uploadError.set(this.mapError(error));
      },
    });
  }

  /** Previsualiza el archivo elegido con el visor de la pantalla 2 (URL de objeto). */
  protected onPreviewFile(file: File): void {
    this.previewRequest++;
    this.previewLoading.set(false);
    this.previewError.set('');
    this.previewFileName.set(file.name);
    this.previewFileSize.set(file.size);
    this.previewSource.set(URL.createObjectURL(file));
    this.previewOpen.set(true);
  }

  // ── Diálogo de vista previa ────────────────────────────────────────

  protected readonly previewOpen = signal(false);
  protected readonly previewSource = signal<string | null>(null);
  protected readonly previewFileName = signal<string>('');
  protected readonly previewAudience = signal<string>('');
  protected readonly previewAudienceCode = signal<string>('');
  protected readonly previewFileSize = signal<number | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal('');
  /** Identifica el último pedido de archivo: una respuesta tardía de otro no pisa la actual. */
  private previewRequest = 0;

  // ── Diálogo de retiro ──────────────────────────────────────────────

  protected readonly discardOpen = signal(false);
  protected readonly discardTarget = signal<HelpManual | null>(null);
  protected readonly discarding = signal(false);

  protected confirmDiscard(): void {
    const manual = this.discardTarget();
    this.discardOpen.set(false);
    this.discardTarget.set(null);
    if (!manual) return;
    this.discarding.set(true);
    this.service.discard(manual.id).subscribe({
      next: () => {
        this.discarding.set(false);
        this.toast.success(
          this.i18n.t('organization.helpManuals.discard.toast.success', {
            audience: this.audienceName(manual.audience),
          }),
        );
        this.manualsResource.reload();
      },
      error: error => {
        this.discarding.set(false);
        this.toast.error(this.mapError(error));
      },
    });
  }

  // ── Errores ────────────────────────────────────────────────────────

  private mapPreviewError(error: unknown): string {
    switch (httpStatusOf(error)) {
      case 404:
        return this.i18n.t('organization.helpManuals.preview.notFound');
      case 401:
      case 403:
        return this.i18n.t('organization.helpManuals.preview.forbidden');
      default:
        return this.i18n.t('organization.helpManuals.preview.error');
    }
  }

  private mapError(error: unknown): string {
    const codeMessage = errorCodeMessage(error, this.i18n);
    if (codeMessage) return codeMessage;
    const status = httpStatusOf(error);
    switch (status) {
      case 400:
        return this.i18n.t('organization.helpManuals.upload.toast.invalidType');
      case 403:
        return this.i18n.t('organization.helpManuals.upload.toast.forbidden');
      case 409:
        return this.i18n.t('organization.helpManuals.upload.toast.conflict');
      case 413:
        return this.i18n.t('organization.helpManuals.upload.toast.tooLarge');
      case 422:
        return this.i18n.t('organization.helpManuals.upload.toast.unprocessable');
      default:
        return this.i18n.t('organization.helpManuals.upload.toast.serverError');
    }
  }

  /** Detiene el refresco periódico al salir de la pantalla. */
  private ensurePolling(): void {
    if (this.pollingInterval) return;
    this.pollingInterval = setInterval(() => this.manualsResource.reload(), 3000);
  }

  private stopPolling(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }
}
