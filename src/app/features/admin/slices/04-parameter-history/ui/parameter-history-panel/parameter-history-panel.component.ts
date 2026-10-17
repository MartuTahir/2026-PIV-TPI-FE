import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericDrawer, GenericSpinner } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { HistoryVersionView } from '../../data-access/parameter-history.model';
import { ParameterHistoryListComponent } from '../parameter-history-list/parameter-history-list.component';

/**
 * Drawer with the change history of a parameter, over the catalog table. The drawer brings the
 * header, the close button, Esc and the backdrop; its body scrolls on its own.
 * Presentational: the catalog page loads the versions and passes them in.
 */
@Component({
  selector: 'app-parameter-history-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericSpinner,
    OverlayFocusDirective,
    ParameterHistoryListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The page renders this component only while a history is open, so the drawer stays open. -->
    <generic-drawer
      [open]="true"
      side="right"
      size="md"
      [title]="'Historial de ' + parameterKey()"
      [subtitle]="summary()"
      closeLabel="Cerrar historial"
      (closed)="closed.emit()"
    >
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
    </generic-drawer>
  `,
  styles: `
    p {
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
  readonly versions = input.required<readonly HistoryVersionView[]>();
  /** True while the history is loading. */
  readonly loading = input(false);
  /** Message of the last failed load, if any. */
  readonly error = input<string | null>(null);

  /** Emits when the admin closes the drawer (close button, Esc or backdrop). */
  readonly closed = output<void>();
  /** Emits when the admin asks to load the history again. */
  readonly retry = output<void>();

  protected readonly summary = computed(() => {
    const count = this.versions().length;
    return `${count} ${count === 1 ? 'versión' : 'versiones'}`;
  });
}
