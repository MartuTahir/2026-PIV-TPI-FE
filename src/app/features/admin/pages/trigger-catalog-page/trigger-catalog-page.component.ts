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
 * Serves as the UI integration entry point for creation (T17), status/template editing (T18),
 * and accessible keyboard navigation with focus restoration (T19).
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
    <main class="catalog-page" aria-labelledby="catalog-heading">
      <header class="page-header">
        <div class="header-titles">
          <h1 id="catalog-heading" class="page-title">Catálogo de Disparadores</h1>
          <p class="page-subtitle">
            Administración de disparadores de eventos vinculados a plantillas de notificación.
          </p>
        </div>
        <div class="header-actions">
          <generic-button
            variant="cyan"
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
          <generic-callout tone="red" title="Error en la operación">
            <p>{{ operationError() }}</p>
          </generic-callout>
        </div>
      }

      @if (triggersResource.isLoading()) {
        <div
          class="state-container loading-state"
          role="status"
          aria-live="polite"
          aria-label="Cargando catálogo de disparadores..."
        >
          <generic-spinner label="Cargando catálogo de disparadores..." />
        </div>
      } @else if (triggersResource.error()) {
        <div class="state-container error-state" role="alert" aria-live="assertive">
          <generic-callout tone="red" title="Error al cargar el catálogo">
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
            title="No hay disparadores configurados"
            description="Aún no se han dado de alta disparadores de notificación en el catálogo del sistema."
          >
            <div class="empty-actions">
              <generic-button
                variant="cyan"
                size="md"
                (click)="onCreateTrigger()"
                aria-label="Crear el primer disparador del sistema"
              >
                + Nuevo Disparador
              </generic-button>
            </div>
          </generic-empty-state>
        </div>
      } @else {
        <div
          class="table-container"
          tabindex="0"
          role="region"
          aria-label="Tabla de disparadores de notificación registrados"
        >
          <table class="catalog-table" role="table" aria-label="Disparadores de notificación">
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
                    <code
                      class="trigger-id"
                      [attr.aria-label]="'Identificador técnico: ' + trigger.triggerId"
                    >
                      {{ trigger.triggerId }}
                    </code>
                  </td>
                  <td class="template-cell">
                    <code
                      class="template-id"
                      [attr.aria-label]="'Identificador de plantilla: ' + trigger.templateId"
                    >
                      {{ trigger.templateId }}
                    </code>
                  </td>
                  <td class="channel-cell">
                    <span
                      class="channel-label"
                      [attr.aria-label]="
                        'Canal: ' + (trigger.channel === 'IN_APP' ? 'En la app' : trigger.channel)
                      "
                    >
                      {{ trigger.channel === 'IN_APP' ? 'En la app' : trigger.channel }}
                    </span>
                  </td>
                  <td class="type-cell">
                    @if (trigger.systemRequired) {
                      <generic-badge
                        tone="gold"
                        appearance="solid"
                        size="sm"
                        aria-label="Disparador obligatorio del sistema: no puede desactivarse"
                      >
                        Protegido
                      </generic-badge>
                    } @else {
                      <span class="configurable-label" aria-label="Disparador configurable">
                        Configurable
                      </span>
                    }
                  </td>
                  <td class="status-cell">
                    <generic-badge
                      [tone]="trigger.status === 'ACTIVO' ? 'green' : 'neutral'"
                      appearance="solid"
                      size="sm"
                      [attr.aria-label]="'Estado actual: ' + trigger.status"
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
                              ? 'Disparador obligatorio del sistema ' +
                                trigger.triggerName +
                                '; no puede pausarse'
                              : 'Pausar disparador ' + trigger.triggerName
                          "
                          [attr.aria-disabled]="trigger.systemRequired ? 'true' : 'false'"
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
                          variant="cyan"
                          size="sm"
                          (click)="onOpenStatusDialog(trigger)"
                          [attr.aria-label]="'Activar disparador ' + trigger.triggerName"
                          title="Activar disparador"
                        >
                          Activar
                        </generic-button>
                      }
                      <generic-button
                        variant="ghost"
                        size="sm"
                        (click)="onEditTrigger(trigger.triggerId)"
                        [attr.aria-label]="'Editar disparador ' + trigger.triggerName"
                        title="Editar disparador"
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
    </main>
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

      .table-container:focus-visible {
        outline: 2px solid var(--tpi-primary, #2563eb);
        outline-offset: 2px;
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
