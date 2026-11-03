import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';

import { GenericButton, GenericButtonStyle, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { injectCurrentUrl } from '../../../../core/layout/navigation/navigation';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  equipmentRejectionKey,
  equipmentSaveErrorKey,
} from '../../../accounting/data-access/accounting-error';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { roadmapFailureStatus } from '../../data-access/load-failure';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import { ReservedLivesService } from '../../data-access/lives/reserved-lives.service';
import {
  equippedIds,
  onTopOfEquipped,
  withEquipped,
} from '../../data-access/inventory/inventory-equipment';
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
 * The maximum lives of the course is not part of the inventory the port returns, so the page
 * asks Accounting for it (`maxLives` of the own account). If that call fails the HUD shows the
 * current lives without a maximum: the inventory itself is still worth showing.
 *
 * The student equips from here too. The HUD hands over the selection and the page saves it
 * through Accounting (`PUT .../me/items/equipped`, which replaces everything that is equipped).
 * Because of that replacement, the save is not built from the Roadmap read, which may be old or
 * may miss what was equipped from another tab: the page first reads what Accounting has equipped
 * now and applies on top of it only what the student changed here (see `onTopOfEquipped`).
 * After a save it shows what Accounting answers is equipped and does not read the inventory
 * again, since the Roadmap read could still hold the previous state. A failed save, or a team
 * that no longer fits the backpack, reads it again to show what is really equipped.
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
  /** A menu can supply its course without changing the current route. */
  readonly embeddedCourseId = input('');
  private readonly data = inject(InventoryDataPort);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(AccountingApiService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Same rule as the world HUD: only a real student session reads the endpoint.
   * Any other role gets a 403 from the backend, where "not enrolled" would be a lie.
   */
  protected readonly isStudentSession = computed(() => this.auth.roles() === 'student');

  private readonly queryParams = this.route.queryParamMap
    ? toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap })
    : signal(this.route.snapshot.queryParamMap);
  private readonly courseId = computed(() => {
    const embedded = this.embeddedCourseId();
    return embedded ? embedded : (this.queryParams().get('course') ?? '');
  });
  private readonly currentUrl = injectCurrentUrl();
  protected readonly backLink = computed(() =>
    this.isStudentSession() && this.courseId()
      ? [this.scopePath('/roadmap/play'), this.courseId()]
      : [this.scopePath('/courses')],
  );
  protected readonly backQuery = computed(() => {
    if (!this.isStudentSession() || !this.courseId()) return undefined;
    const roadmap = this.queryParams().get('roadmap');
    const group = this.queryParams().get('group');
    return { ...(roadmap ? { roadmap } : {}), ...(group ? { group } : {}) };
  });
  protected readonly blocked = computed(() =>
    !this.isStudentSession() ? 'not-student' : !this.courseId() ? 'no-course' : undefined,
  );

  protected scopePath(path: string): string {
    return scopeOrganizationPath(organizationPathPrefix(this.currentUrl()), path);
  }
  /** Vidas retenidas por intentos abiertos: el contador del inventario las nombra. */
  private readonly reservedLives = inject(ReservedLivesService);
  // The tally says how many lives are reserved; this names the attempts holding them.
  private readonly reservedNamesEffect = effect(() => {
    const view = this.view();
    const courseId = this.courseId();
    if (!view || !courseId) return;
    void this.reservedLives.load(courseId, view.reservedLives, view.freeLives);
  });
  protected readonly reservedIn = computed(() =>
    this.reservedLives
      .holders()
      .map(holder => holder.title)
      .filter(title => title.length > 0),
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

  /**
   * The own account in Accounting, for the maximum lives. Its failure is not shown on purpose:
   * the inventory is worth showing without the maximum, and the HUD then drops it.
   */
  private readonly account = this.accounting.myAccountResource(() =>
    this.blocked() ? undefined : this.courseId(),
  );

  /** Maximum lives of the course, or `null` while Accounting has not said it or says nonsense. */
  protected readonly maxLives = computed(() => {
    const max = !this.blocked() && this.account.hasValue() ? this.account.value()?.maxLives : null;
    return typeof max === 'number' && Number.isInteger(max) && max > 0 ? max : null;
  });

  private readonly _saving = signal(false);
  private readonly _equipError = signal<string | null>(null);

  private readonly _savesEnded = signal(0);

  /** True while the equipment is being saved. */
  protected readonly saving = this._saving.asReadonly();

  /** Saves that have ended, whatever each answered: the HUD starts its picks again after each. */
  protected readonly savesEnded = this._savesEnded.asReadonly();

  /** Dictionary key of why the last save did not work, or `null`. */
  protected readonly equipError = this._equipError.asReadonly();

  protected load(): void {
    this.inventory.reload();
  }

  /**
   * Saves the selection on top of what Accounting has equipped right now, so a save never
   * unequips what the student did not touch here. Units Accounting rejected are said in a
   * message and stay as Accounting has them; a failed save is never retried here, the student
   * decides.
   */
  protected equip(itemInstanceIds: readonly string[]): void {
    const courseId = this.courseId();
    const view = this.view();
    if (!courseId || this.blocked() || !view || this._saving()) return;
    const shown = equippedIds(view.items);
    const selection = new Set(itemInstanceIds);
    this._saving.set(true);
    this._equipError.set(null);
    this.accounting
      .getMyItems(courseId)
      .pipe(
        switchMap(fresh => {
          const next = onTopOfEquipped(fresh.items, shown, selection);
          return next.fits
            ? this.accounting
                .replaceMyEquipment(courseId, next.items)
                .pipe(map(result => ({ result, gone: next.gone })))
            : of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: saved => {
          this._saving.set(false);
          this._savesEnded.update(count => count + 1);
          // The student moved to another course while this one was saving: its answer is not
          // about what is on screen now.
          if (this.courseId() !== courseId) return;
          if (!saved) {
            // Something was equipped elsewhere meanwhile and the team no longer fits.
            this._equipError.set('inventoryRm.equipTooMany');
            this.load();
            return;
          }
          if (saved.result.rejected.length > 0) {
            this._equipError.set(equipmentRejectionKey(saved.result.rejected));
          } else if (saved.gone > 0) {
            this._equipError.set('inventoryRm.equipSomeGone');
          }
          this.inventory.update(current =>
            current
              ? { ...current, items: withEquipped(current.items, saved.result.items) }
              : current,
          );
        },
        error: (error: unknown) => {
          this._saving.set(false);
          this._savesEnded.update(count => count + 1);
          if (this.courseId() !== courseId) return;
          this._equipError.set(equipmentSaveErrorKey(error));
          this.load();
        },
      });
  }
}
