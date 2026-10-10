import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryListComponent } from '../parameter-history-list/parameter-history-list.component';

/**
 * Side panel with the change history of a parameter, next to the catalog table. Shows the
 * same panel frame as the edit form: fixed header, body that scrolls on its own.
 * Presentational: the catalog page loads the versions and passes them in.
 */
@Component({
  selector: 'app-parameter-history-panel',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericSpinner, ParameterHistoryListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closed.emit()',
  },
  template: `
    <div class="history-panel" role="region" [attr.aria-label]="'Historial de ' + parameterKey()">
      <header class="panel-header">
        <div class="title-group">
          <h3 class="panel-title">Historial</h3>
          <span class="panel-subtitle">{{ parameterKey() }} · {{ summary() }}</span>
        </div>
        <button
          type="button"
          class="panel-close-btn"
          aria-label="Cerrar historial"
          (click)="closed.emit()"
        >
          <svg class="close-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div class="panel-body">
        @if (loading()) {
          <div class="loading-state">
            <generic-spinner size="lg" label="Cargando historial de versiones..." />
          </div>
        } @else if (error()) {
          <generic-callout tone="danger" title="Error">
            <p>{{ error() }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry.emit()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else if (versions().length === 0) {
          <generic-callout tone="info" title="Sin historial">
            <p>No se registran cambios históricos adicionales para {{ parameterKey() }}.</p>
          </generic-callout>
        } @else {
          <app-parameter-history-list [versions]="versions()" [parameterKey]="parameterKey()" />
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .history-panel {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      /* Same frame as the table next to it, so both edges line up. */
      background: var(--bg-surface, #14171f);
      border: var(--border-width, 1px) solid var(--border-subtle, #282f3d);
      border-radius: var(--radius-card, 8px);
    }

    .panel-header {
      display: flex;
      flex: none;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem 1.25rem 0.625rem;
      border-bottom: 1px solid var(--tpi-border, #282f3d);
    }

    .panel-title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--tpi-text, #e4e2dc);
    }

    .panel-subtitle {
      display: inline-block;
      margin-top: 0.25rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--tpi-text-secondary, #8f918e);
    }

    .panel-close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-control, 4px);
      background: transparent;
      color: var(--tpi-text-secondary, #8f918e);
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .panel-close-btn:hover {
      background: rgb(255 255 255 / 8%);
      color: var(--tpi-text, #e4e2dc);
    }

    .panel-close-btn:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .close-icon {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
    }

    .panel-body {
      flex: 1;
      min-height: 0;
      padding: 0.9rem 1.25rem 1.25rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .panel-body p {
      margin: 0;
    }

    .loading-state {
      display: flex;
      justify-content: center;
      padding: 2rem 0;
    }
  `,
})
export class ParameterHistoryPanelComponent {
  /** Key of the parameter, e.g. "PAR-01". */
  readonly parameterKey = input.required<string>();
  /** Versions sorted newest first. */
  readonly versions = input.required<readonly ParameterHistoryEntry[]>();
  /** True while the history is loading. */
  readonly loading = input(false);
  /** Message of the last failed load, if any. */
  readonly error = input<string | null>(null);

  /** Emits when the admin closes the panel. */
  readonly closed = output<void>();
  /** Emits when the admin asks to load the history again. */
  readonly retry = output<void>();

  protected readonly summary = computed(() => {
    const count = this.versions().length;
    return `${count} ${count === 1 ? 'versión' : 'versiones'}`;
  });
}
