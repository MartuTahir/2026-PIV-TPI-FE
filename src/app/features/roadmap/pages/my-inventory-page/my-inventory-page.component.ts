import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GenericButton, GenericButtonStyle, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { roadmapFailureStatus } from '../../data-access/load-failure';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import {
  InventoryApiError,
  inventoryErrorKindFor,
} from '../../data-access/inventory/inventory-error';
import { INVENTORY_ERROR_COPY } from '../../ui/inventory-hud/inventory-error-copy';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';

/**
 * Student inventory screen (T-40.3, HU-40). Container: owns the port call and
 * the three top-level states (loading / error / loaded) and delegates the rendered
 * view to `app-inventory-hud`, which owns the empty state because it owns the list.
 *
 * The course travels in the `?course=` query param (same convention as the
 * accounting inventory page); the route itself carries no course segment.
 * Without it, or outside a student session, the page does not call the port: it explains
 * what is missing (a course to choose, a student account) instead of a load error that a
 * retry could never fix.
 *
 * Read-only: Roadmap never equips or unequips, so the screen only calls
 * {@link InventoryDataPort.inventoryResource} and exposes a manual refresh.
 */
@Component({
  selector: 'app-my-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericSpinner,
    InventoryHudComponent,
    TPipe,
  ],
  templateUrl: './my-inventory-page.component.html',
  styleUrl: './my-inventory-page.component.css',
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

  private readonly queryParams = this.route.queryParamMap
    ? toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap })
    : signal(this.route.snapshot.queryParamMap);
  private readonly courseId = computed(() => this.queryParams().get('course') ?? '');
  protected readonly blocked = computed(() =>
    !this.isStudentSession() ? 'not-student' : !this.courseId() ? 'no-course' : undefined,
  );
  private readonly inventory = this.data.inventoryResource(() =>
    this.blocked() ? undefined : this.courseId(),
  );
  protected readonly loading = computed(() => !this.blocked() && this.inventory.isLoading());
  protected readonly view = computed(() =>
    !this.blocked() && this.inventory.hasValue() ? this.inventory.value() : undefined,
  );
  protected readonly errorCopy = computed(() => {
    if (this.blocked()) return undefined;
    const error = this.inventory.error();
    if (!error) return undefined;
    const status = roadmapFailureStatus(error) ?? 0;
    const kind = error instanceof InventoryApiError ? error.kind : inventoryErrorKindFor(status);
    return INVENTORY_ERROR_COPY[kind];
  });

  protected load(): void {
    this.inventory.reload();
  }
}
