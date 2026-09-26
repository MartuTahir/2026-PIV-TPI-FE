import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { NotificationTrigger } from '../../data-access/notification-trigger.models';
import { NotificationTriggerService } from '../../data-access/notification-trigger.service';
import { TriggerFormModalComponent } from '../../ui/trigger-form-modal/trigger-form-modal.component';
import { TriggerStatusDialogComponent } from '../../ui/trigger-status-dialog/trigger-status-dialog.component';

/**
 * ADMIN page component for managing the Notification Trigger Catalog.
 * Provides views for loading, empty, error, and loaded states with trigger listings.
 * Serves as the UI integration entry point for creation (T17) and editing (T18).
 */
@Component({
  selector: 'app-trigger-catalog-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericBadge,
    GenericSpinner,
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
        <div class="state-container error-banner-container" role="alert">
          <generic-callout tone="red" title="Error en la operación">
            <p>{{ operationError() }}</p>
          </generic-callout>
        </div>
      }

      @if (triggersResource.isLoading()) {
        <div class="state-container loading-state" role="status" aria-live="polite">
          <generic-spinner label="Cargando catálogo de disparadores..." />
        </div>
      } @else if (triggersResource.error()) {
        <div class="state-container error-state" role="alert">
          <generic-callout tone="red" title="Error al cargar el catálogo">
            <p>No fue posible obtener el catálogo de disparadores desde el servidor.</p>
            <div class="callout-actions">
              <generic-button variant="ghost" size="sm" (click)="onRetry()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (isEmpty()) {
        <div class="state-container empty-state">
          <generic-empty-state
            title="No hay disparadores configurados"
            description="Aún no se han dado de alta disparadores de notificación en el catálogo del sistema."
          >
            <div class="empty-actions">
              <generic-button variant="primary" size="md" (click)="onCreateTrigger()">
                + Nuevo Disparador
              </generic-button>
            </div>
          </generic-empty-state>
        </div>
      } @else {
        <div class="table-container" tabindex="0" role="region" aria-label="Tabla de disparadores">
          <table class="catalog-table" role="table">
            <thead>
              <tr role="row">
                <th scope="col">Disparador (Trigger)</th>
                <th scope="col">Plantilla Asignada</th>
                <th scope="col">Canal</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col" class="actions-col">Acción</th>
              </tr>
            </thead>
            <tbody>
              @for (trigger of triggers(); track trigger.triggerId) {
                <tr class="table-row" role="row">
                  <td class="trigger-info-cell">
                    <span class="trigger-name">{{ trigger.triggerName }}</span>
                    <code class="trigger-id">{{ trigger.triggerId }}</code>
                  </td>
                  <td class="template-cell">
                    <code class="template-id">{{ trigger.templateId }}</code>
                  </td>
                  <td class="channel-cell">
                    <span class="channel-label">{{ trigger.channel }}</span>
                  </td>
                  <td class="type-cell">
                    @if (trigger.systemRequired) {
                      <generic-badge
                        tone="gold"
                        appearance="solid"
                        size="sm"
                        aria-label="Disparador protegido del sistema"
                      >
                        Protegido
                      </generic-badge>
                    } @else {
                      <span class="configurable-label">Configurable</span>
                    }
                  </td>
                  <td class="status-cell">
                    <generic-badge
                      [tone]="trigger.status === 'ACTIVO' ? 'green' : 'neutral'"
                      appearance="solid"
                      size="sm"
                      [attr.aria-label]="'Estado: ' + trigger.status"
                    >
                      {{ trigger.status }}
                    </generic-badge>
                  </td>
                  <td class="actions-cell">
                    <div class="actions-group">
                      @if (trigger.status === 'ACTIVO') {
                        <generic-button
                          variant="ghost"
                          size="sm"
                          [disabled]="trigger.systemRequired"
                          (click)="onOpenStatusDialog(trigger)"
                          [attr.aria-label]="
                            trigger.systemRequired
                              ? 'Disparador obligatorio del sistema; no puede pausarse'
                              : 'Pausar disparador ' + trigger.triggerName
                          "
                          [attr.title]="
                            trigger.systemRequired
                              ? 'Disparador obligatorio del sistema; no puede desactivarse'
                              : 'Pausar disparador'
                          "
                        >
                          Pausar
                        </generic-button>
                      } @else {
                        <generic-button
                          variant="secondary"
                          size="sm"
                          (click)="onOpenStatusDialog(trigger)"
                          [attr.aria-label]="'Activar disparador ' + trigger.triggerName"
                        >
                          Activar
                        </generic-button>
                      }
                      <generic-button
                        variant="secondary"
                        size="sm"
                        (click)="onEditTrigger(trigger.triggerId)"
                        [attr.aria-label]="'Editar disparador ' + trigger.triggerName"
                      >
                        Editar
                      </generic-button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Create & Edit modal integration for T17/T18 -->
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

      <!-- Status confirmation dialog for T18 -->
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
        padding: 1.5rem;
      }

      .catalog-page {
        display: grid;
        gap: 1.5rem;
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

      .empty-actions {
        margin-top: 1rem;
      }

      .table-container {
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.5rem);
        background: var(--tpi-surface, #ffffff);
        overflow-x: auto;
      }

      .catalog-table {
        width: 100%;
        border-collapse: collapse;
        text-align: left;
        font-size: 0.875rem;
      }

      .catalog-table th {
        padding: 0.75rem 1rem;
        font-weight: 600;
        color: var(--tpi-text-secondary, #4b5563);
        background: var(--tpi-bg-subtle, #f9fafb);
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .catalog-table td {
        padding: 0.875rem 1rem;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
        vertical-align: middle;
      }

      .catalog-table tr:last-child td {
        border-bottom: none;
      }

      .table-row:hover {
        background-color: var(--tpi-bg-hover, #f3f4f6);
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

      .actions-col,
      .actions-cell {
        text-align: right;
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

  /** Whether the catalog is loaded but has 0 items */
  readonly isEmpty = computed<boolean>(() => {
    return !this.triggersResource.isLoading() && !this.triggersResource.error() && this.triggers().length === 0;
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
   * Opens the create trigger flow (T17 entry point).
   */
  onCreateTrigger(): void {
    this.operationError.set(null);
    this.activeModal.set('create');
  }

  /**
   * Opens the edit trigger flow with the target triggerId (T17/T18 entry point).
   *
   * @param triggerId Technical identifier of the trigger to edit.
   */
  onEditTrigger(triggerId: string): void {
    this.operationError.set(null);
    this.selectedTriggerId.set(triggerId);
    this.activeModal.set('edit');
  }

  /**
   * Opens the activation/deactivation confirmation dialog (T18).
   *
   * @param trigger target trigger.
   */
  onOpenStatusDialog(trigger: NotificationTrigger): void {
    this.operationError.set(null);
    this.statusDialogTrigger.set(trigger);
  }

  /**
   * Closes the activation/deactivation confirmation dialog.
   */
  onCloseStatusDialog(): void {
    this.statusDialogTrigger.set(null);
  }

  /**
   * Confirms activation or deactivation of the selected trigger (T18).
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
        },
        error: err => {
          this.statusDialogTrigger.set(null);
          const serverCode = err?.error?.code;
          const msg =
            serverCode === 'SYSTEM_TRIGGER_CANNOT_BE_DISABLED'
              ? 'El disparador es obligatorio para el sistema y no puede ser desactivado.'
              : err?.error?.message ??
                err?.message ??
                'Ocurrió un error al cambiar el estado del disparador.';
          this.operationError.set(msg);
          this.triggerService.reload();
        },
      });
  }

  /**
   * Closes active modal and refreshes catalog data without a browser reload (UI-10).
   */
  onCloseModal(): void {
    this.activeModal.set(null);
    this.selectedTriggerId.set(null);
    this.triggerService.reload();
  }

  /**
   * Retries fetching the trigger catalog after a network or API failure (UI-07, UI-10).
   */
  onRetry(): void {
    this.triggerService.reload();
  }
}
