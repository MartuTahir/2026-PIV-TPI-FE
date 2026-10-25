import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { GenericButton, GenericButtonStyle, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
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
 * Without it, or outside a student session, the page does not call the port: it explains
 * what is missing (a course to choose, a student account) instead of a load error that a
 * retry could never fix.
 *
 * The maximum lives of the course is not part of the inventory the port returns, so the page
 * asks Accounting for it (`maxLives` of the own account). If that call fails the HUD shows the
 * current lives without a maximum: the inventory itself is still worth showing.
 *
 * Read-only for now: the screen calls {@link InventoryDataPort.getInventory} and exposes a
 * manual refresh.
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
  private readonly accounting = inject(AccountingApiService);

  /**
   * Same rule as the world HUD: only a real student session reads the endpoint.
   * Any other role gets a 403 from the backend, where "not enrolled" would be a lie.
   */
  protected readonly isStudentSession = computed(() => this.auth.roles() === 'student');

  private readonly _view = signal<InventoryView | undefined>(undefined);
  private readonly _errorKind = signal<InventoryErrorKind | undefined>(undefined);
  private readonly _blocked = signal<'no-course' | 'not-student' | undefined>(undefined);
  private readonly _maxLives = signal<number | null>(null);

  /** Maximum lives of the course, or `null` while Accounting has not said it. */
  protected readonly maxLives = this._maxLives.asReadonly();

  /** Why the inventory cannot be requested at all (not a failure: nothing was asked). */
  protected readonly blocked = this._blocked.asReadonly();

  protected readonly loading = computed(
    () => this._view() === undefined && !this._errorKind() && !this._blocked(),
  );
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
    this._blocked.set(undefined);
    const courseId = this.route.snapshot.queryParamMap.get('course');
    if (!this.isStudentSession() || !courseId) {
      this._view.set(undefined);
      this._blocked.set(this.isStudentSession() ? 'no-course' : 'not-student');
      return;
    }
    this.data.getInventory(courseId).subscribe({
      next: view => this._view.set(view),
      error: (error: unknown) => {
        this._view.set(undefined);
        this._errorKind.set(error instanceof InventoryApiError ? error.kind : 'unknown');
      },
    });
    this.loadMaxLives(courseId);
  }

  /** Reads the course maximum from the own Accounting account; any failure leaves it unknown. */
  private loadMaxLives(courseId: string): void {
    this.accounting
      .getMyAccount(courseId)
      .pipe(
        map(account =>
          Number.isInteger(account.maxLives) && account.maxLives > 0 ? account.maxLives : null,
        ),
        catchError(() => of(null)),
      )
      .subscribe(max => this._maxLives.set(max));
  }
}
