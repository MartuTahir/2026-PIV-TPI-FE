import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { NotificationTrigger } from '../../data-access/notification-trigger.models';
import { NotificationTriggerService } from '../../data-access/notification-trigger.service';
import { TriggerFormModalComponent } from '../../ui/trigger-form-modal/trigger-form-modal.component';
import { TriggerStatusDialogComponent } from '../../ui/trigger-status-dialog/trigger-status-dialog.component';

/**
 * ADMIN page component for managing the Notification Trigger Catalog.
 * Provides views for loading, empty, error, and loaded states with trigger listings.
 * Serves as the UI integration entry point for creation (T17), status/template editing (T18),
 * and accessible keyboard navigation with focus restoration (T19).
 */
@Component({
  selector: 'app-trigger-catalog-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericBadge,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericEmptyState,
    GenericCallout,
    TriggerFormModalComponent,
    TriggerStatusDialogComponent,
  ],
  template: `
    <section class="catalog-page" aria-labelledby="catalog-heading">
      <header class="page-header">
        <div class="header-titles">
          <h1 id="catalog-heading" class="page-title">Catálogo de Disparadores</h1>
          <p class="page-subtitle">
            Administración de disparadores de eventos vinculados a plantillas de notificación.
          </p>
        </div>
        <div class="header-actions">
          <generic-button
            variant="primary"
            size="md"
            (click)="onCreateTrigger()"
            aria-label="Crear nuevo disparador de notificación"
          >
            + Nuevo Disparador
          </generic-button>
        </div>
      </header>

      @if (operationError()) {
        <div class="state-container error-banner-container" role="alert" aria-live="assertive">
          <generic-callout tone="danger" [title]="'Error en la operación'">
            <p>{{ operationError() }}</p>
          </generic-callout>
        </div>
      }

      @if (triggersResource.isLoading() && !triggersResource.hasValue()) {
        <div class="state-container loading-state" role="status" aria-busy="true">
          <span class="tpi-sr-only">Cargando catálogo de disparadores...</span>
          <generic-skeleton variant="text" [lines]="5" aria-hidden="true" />
        </div>
      } @else if (triggersResource.error()) {
        <div class="state-container error-state" role="alert" aria-live="assertive">
          <generic-callout tone="danger" [title]="'Error al cargar el catálogo'">
            <p>No fue posible obtener el catálogo de disparadores desde el servidor.</p>
            <div class="callout-actions">
              <generic-button
                variant="ghost"
                size="sm"
                (click)="onRetry()"
                aria-label="Reintentar carga del catálogo de disparadores"
              >
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (isEmpty()) {
        <div class="state-container empty-state" role="region" aria-label="Catálogo sin elementos">
          <generic-empty-state
            [title]="'No hay disparadores configurados'"
            description="Aún no se han dado de alta disparadores de notificación en el catálogo del sistema."
          >
            <div action>
              <generic-button
                variant="primary"
                size="sm"
                (click)="onCreateTrigger()"
                aria-label="Crear el primer disparador del sistema"
              >
                + Nuevo Disparador
              </generic-button>
            </div>
          </generic-empty-state>
        </div>
      } @else {
        <generic-table
          rowKey="triggerId"
          [columns]="columns"
          [rows]="rows()"
          [searchable]="false"
          [pageSize]="rows().length"
          caption="Disparadores de notificación"
          emptyMessage="No hay disparadores configurados"
        >
          <ng-template genericTableCell="triggerName" let-row>
            @let trigger = triggerOf(row);
            <div class="trigger-info-cell">
              <span class="trigger-name">{{ trigger.triggerName }}</span>
              <code class="trigger-id">{{ trigger.triggerId }}</code>
            </div>
          </ng-template>

          <ng-template genericTableCell="templateId" let-row>
            <code class="template-id">{{ triggerOf(row).templateId }}</code>
          </ng-template>

          <ng-template genericTableCell="type" let-row>
            @if (triggerOf(row).systemRequired) {
              <generic-badge tone="gold" appearance="soft" size="sm">Protegido</generic-badge>
            } @else {
              <span class="configurable-label">Configurable</span>
            }
          </ng-template>

          <ng-template genericTableCell="status" let-row>
            @let trigger = triggerOf(row);
            <generic-badge
              [tone]="trigger.status === 'ACTIVO' ? 'success' : 'neutral'"
              appearance="soft"
              size="sm"
            >
              {{ trigger.status }}
            </generic-badge>
          </ng-template>

          <ng-template genericTableCell="actions" let-row>
            @let trigger = triggerOf(row);
            <div class="actions-group">
              @if (trigger.status === 'ACTIVO') {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="trigger.systemRequired"
                  [ariaLabel]="
                    trigger.systemRequired
                      ? 'Disparador obligatorio del sistema ' +
                        trigger.triggerName +
                        '; no puede pausarse'
                      : 'Pausar disparador ' + trigger.triggerName
                  "
                  (click)="onOpenStatusDialog(trigger)"
                >
                  Pausar
                </generic-button>
              } @else {
                <generic-button
                  variant="primary"
                  size="sm"
                  [ariaLabel]="'Activar disparador ' + trigger.triggerName"
                  (click)="onOpenStatusDialog(trigger)"
                >
                  Activar
                </generic-button>
              }
              <generic-button
                variant="ghost"
                size="sm"
                [ariaLabel]="'Editar disparador ' + trigger.triggerName"
                (click)="onEditTrigger(trigger.triggerId)"
              >
                Editar
              </generic-button>
            </div>
          </ng-template>
        </generic-table>
      }

      <!-- Create & Edit modal integration for T17/T18/T19 -->
      @if (activeModal() === 'create') {
        <app-trigger-form-modal
          mode="create"
          (saved)="onCloseModal()"
          (cancelled)="onCloseModal()"
        />
      }

      @if (activeModal() === 'edit' && selectedTrigger()) {
        <app-trigger-form-modal
          mode="edit"
          [trigger]="selectedTrigger()"
          (saved)="onCloseModal()"
          (cancelled)="onCloseModal()"
        />
      }

      <!-- Status confirmation dialog for T18/T19 -->
      @if (statusDialogTrigger()) {
        <app-trigger-status-dialog
          [trigger]="statusDialogTrigger()!"
          (confirmed)="onConfirmStatusChange($event)"
          (cancelled)="onCloseStatusDialog()"
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .catalog-page {
        display: grid;
        gap: var(--page-gap);
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .page-title {
        font-size: 1.5rem;
        font-weight: 700;
        margin: 0;
        color: var(--tpi-text, #111827);
      }

      .page-subtitle {
        font-size: 0.875rem;
        margin: 0.25rem 0 0;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .state-container {
        padding: 3rem 1rem;
        display: flex;
        justify-content: center;
        align-items: center;
      }

      .callout-actions {
        margin-top: 0.75rem;
      }

      .trigger-info-cell {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      .trigger-name {
        font-weight: 600;
        color: var(--tpi-text, #111827);
      }

      .trigger-id,
      .template-id {
        font-family: monospace;
        font-size: 0.75rem;
        background: var(--tpi-bg-subtle, #f3f4f6);
        padding: 0.125rem 0.375rem;
        border-radius: 0.25rem;
        color: var(--tpi-text-secondary, #374151);
        width: fit-content;
      }

      .channel-label {
        font-weight: 500;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .configurable-label {
        font-size: 0.8125rem;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .actions-group {
        display: flex;
        gap: 0.5rem;
        justify-content: flex-end;
        align-items: center;
      }

      .error-banner-container {
        padding: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TriggerCatalogPageComponent {
  private readonly triggerService = inject(NotificationTriggerService);

  /** Stores previous active element for accessible focus restoration (A11Y-14) */
  private lastActiveElement: HTMLElement | null = null;

  /** Reactive resource query loading catalog triggers */
  readonly triggersResource = this.triggerService.triggersResource;

  /** Unwrapped trigger items or empty list */
  readonly triggers = computed<NotificationTrigger[]>(() => {
    const res = this.triggersResource.value();
    if (!res) {
      return [];
    }
    // Handle either direct array or ApiResponse wrapper
    if (Array.isArray(res)) {
      return res;
    }
    const maybeEnveloped = res as { data?: NotificationTrigger[] };
    return maybeEnveloped.data ?? [];
  });

  /** Columns of the catalog; the cells render the trigger itself, looked up by its id. */
  readonly columns: GenericTableColumn[] = [
    { key: 'triggerName', header: 'Disparador (Trigger)' },
    { key: 'templateId', header: 'Plantilla asignada', priority: 'secondary' },
    { key: 'channel', header: 'Canal', priority: 'secondary' },
    { key: 'type', header: 'Tipo', priority: 'secondary' },
    { key: 'status', header: 'Estado' },
    { key: 'actions', header: 'Acción', align: 'right' },
  ];

  /** Table rows: simple values, plus the id that finds the trigger behind each row. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.triggers().map(trigger => ({
      triggerId: trigger.triggerId,
      triggerName: trigger.triggerName,
      templateId: trigger.templateId,
      channel: trigger.channel === 'IN_APP' ? 'En la app' : trigger.channel,
      type: trigger.systemRequired ? 'Protegido' : 'Configurable',
      status: trigger.status,
      actions: null,
    })),
  );

  private readonly triggersById = computed(
    () => new Map(this.triggers().map(trigger => [trigger.triggerId, trigger])),
  );

  /** The trigger a table row stands for. */
  triggerOf(row: GenericTableRow): NotificationTrigger {
    return this.triggersById().get(String(row['triggerId']))!;
  }

  /** Whether the catalog is loaded but has 0 items */
  readonly isEmpty = computed<boolean>(() => {
    return (
      !this.triggersResource.isLoading() &&
      !this.triggersResource.error() &&
      this.triggers().length === 0
    );
  });

  /** Active management modal state: 'create' | 'edit' | null */
  readonly activeModal = signal<'create' | 'edit' | null>(null);

  /** Currently selected triggerId for edit flow */
  readonly selectedTriggerId = signal<string | null>(null);

  /** Selected trigger model instance for edit mode */
  readonly selectedTrigger = computed<NotificationTrigger | null>(() => {
    const id = this.selectedTriggerId();
    if (!id) {
      return null;
    }
    return this.triggers().find(t => t.triggerId === id) ?? null;
  });

  /** Trigger target of the status transition dialog */
  readonly statusDialogTrigger = signal<NotificationTrigger | null>(null);

  /** Operation error message banner */
  readonly operationError = signal<string | null>(null);

  /**
   * Opens the create trigger flow (T17/T19 entry point).
   */
  onCreateTrigger(): void {
    this.captureActiveElement();
    this.operationError.set(null);
    this.activeModal.set('create');
  }

  /**
   * Opens the edit trigger flow with the target triggerId (T17/T18/T19 entry point).
   *
   * @param triggerId Technical identifier of the trigger to edit.
   */
  onEditTrigger(triggerId: string): void {
    this.captureActiveElement();
    this.operationError.set(null);
    this.selectedTriggerId.set(triggerId);
    this.activeModal.set('edit');
  }

  /**
   * Opens the activation/deactivation confirmation dialog (T18/T19).
   *
   * @param trigger target trigger.
   */
  onOpenStatusDialog(trigger: NotificationTrigger): void {
    this.captureActiveElement();
    this.operationError.set(null);
    this.statusDialogTrigger.set(trigger);
  }

  /**
   * Closes the activation/deactivation confirmation dialog and restores focus.
   */
  onCloseStatusDialog(): void {
    this.statusDialogTrigger.set(null);
    this.restoreActiveElement();
  }

  /**
   * Confirms activation or deactivation of the selected trigger (T18/T19).
   *
   * @param reason mandatory audit modification reason.
   */
  onConfirmStatusChange(reason: string): void {
    const target = this.statusDialogTrigger();
    if (!target) {
      return;
    }

    const nextStatus = target.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    this.triggerService
      .updateTrigger(target.triggerId, {
        status: nextStatus,
        modificationReason: reason,
      })
      .subscribe({
        next: () => {
          this.statusDialogTrigger.set(null);
          this.operationError.set(null);
          this.triggerService.reload();
          this.restoreActiveElement();
        },
        error: (err: unknown) => {
          this.statusDialogTrigger.set(null);
          const errorPayload = err as
            { error?: { code?: string; message?: string }; message?: string } | undefined;
          const serverCode = errorPayload?.error?.code;
          const msg =
            serverCode === 'SYSTEM_TRIGGER_CANNOT_BE_DISABLED'
              ? 'El disparador es obligatorio para el sistema y no puede ser desactivado.'
              : (errorPayload?.error?.message ??
                errorPayload?.message ??
                'Ocurrió un error al cambiar el estado del disparador.');
          this.operationError.set(msg);
          this.triggerService.reload();
          this.restoreActiveElement();
        },
      });
  }

  /**
   * Closes active modal, refreshes catalog data, and restores focus (A11Y-14).
   */
  onCloseModal(): void {
    this.activeModal.set(null);
    this.selectedTriggerId.set(null);
    this.triggerService.reload();
    this.restoreActiveElement();
  }

  /**
   * Retries fetching the trigger catalog after a network or API failure (UI-07, UI-10).
   */
  onRetry(): void {
    this.triggerService.reload();
  }

  /**
   * Captures the element that had focus before opening an overlay (A11Y-14).
   */
  private captureActiveElement(): void {
    if (typeof document !== 'undefined') {
      this.lastActiveElement = document.activeElement as HTMLElement | null;
    }
  }

  /**
   * Restores focus to the element that was focused prior to overlay opening (A11Y-14).
   */
  private restoreActiveElement(): void {
    if (this.lastActiveElement) {
      const el = this.lastActiveElement;
      setTimeout(() => {
        el.focus();
        this.lastActiveElement = null;
      });
    }
  }
}
