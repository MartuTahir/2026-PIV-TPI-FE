import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import {
  InventoryApiError,
  type InventoryErrorKind,
} from '../../data-access/inventory/inventory-error';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { INVENTORY_ERROR_COPY } from '../../ui/inventory-hud/inventory-error-copy';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';

/**
 * Student inventory screen (T-40.3, HU-40). Container: owns the port call and
 * the three top-level states (loading / error / loaded) and delegates the rendered
 * view to `app-inventory-hud`, which owns the empty state because it owns the list.
 *
 * The course travels in the `?course=` query param (same convention as the
 * accounting inventory page); the route itself carries no course segment.
 * Without it, or outside a student session, the page shows the generic error
 * instead of calling the port.
 *
 * Read-only: Roadmap never equips or unequips, so the screen only calls
 * {@link InventoryDataPort.getInventory} and exposes a manual refresh.
 */
@Component({
  selector: 'app-my-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    InventoryHudComponent,
    TPipe,
  ],
  template: `
    <div class="bar">
      <h2 class="bar-title title-font">{{ 'inventoryRm.page' | t }}</h2>
      <generic-button variant="ghost" size="sm" routerLink="/roadmap/student">
        {{ 'inventoryRm.back' | t }}
      </generic-button>
    </div>

    @if (loading()) {
      <generic-spinner [label]="'inventoryRm.loading' | t" />
    } @else if (errorCopy(); as copy) {
      <generic-callout [tone]="copy.retryable ? 'danger' : 'gold'" [title]="copy.title | t">
        <p>{{ copy.body | t }}</p>
        @if (copy.retryable) {
          <generic-button variant="ghost" size="sm" (click)="load()">
            {{ 'inventoryRm.pageRetry' | t }}
          </generic-button>
        }
      </generic-callout>
    } @else if (view(); as v) {
      <app-inventory-hud [view]="v" (refresh)="load()" />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .bar-title {
      font-size: 0.875rem;
      letter-spacing: 0.05em;
    }
  `,
})
export class MyInventoryPageComponent {
  private readonly data = inject(InventoryDataPort);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  /**
   * Same rule as the world HUD: only a real student session reads the endpoint.
   * Any other role gets a 403 from the backend, where "not enrolled" would be a lie.
   */
  protected readonly isStudentSession = computed(() => this.auth.roles() === 'student');

  private readonly _view = signal<InventoryView | undefined>(undefined);
  private readonly _errorKind = signal<InventoryErrorKind | undefined>(undefined);

  protected readonly loading = computed(() => this._view() === undefined && !this._errorKind());
  protected readonly view = computed(() => this._view());
  protected readonly errorCopy = computed(() => {
    const kind = this._errorKind();
    return kind ? INVENTORY_ERROR_COPY[kind] : undefined;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this._errorKind.set(undefined);
    const courseId = this.route.snapshot.queryParamMap.get('course');
    if (!this.isStudentSession() || !courseId) {
      this._view.set(undefined);
      this._errorKind.set('unknown');
      return;
    }
    this.data.getInventory(courseId).subscribe({
      next: view => this._view.set(view),
      error: (error: unknown) => {
        this._view.set(undefined);
        this._errorKind.set(error instanceof InventoryApiError ? error.kind : 'unknown');
      },
    });
  }
}
