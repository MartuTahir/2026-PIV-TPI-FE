import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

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
  toAccountingLoadError,
} from '../../../accounting/data-access/accounting-error';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendEquipSelectionItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { CourseAccountingService } from '../../../accounting/data-access/course-accounting.service';
import { AccountingLoadErrorComponent } from '../../../accounting/ui/accounting-load-error/accounting-load-error.component';
import { EconomyInventoryComponent } from '../../../accounting/ui/economy-inventory/economy-inventory.component';

/**
 * Student inventory screen of Roadmap, opened from the inventory button of the worlds map.
 *
 * It shows the same backpack as the wallet (`app-economy-inventory`): the items the student
 * has and the rows of slots where they are equipped, so the student sees one inventory
 * wherever they open it and does not leave Roadmap to equip before a challenge. The data and
 * the save are the wallet's too: the accounting of the course from Accounting
 * (`CourseAccountingService`) and `PUT .../me/items/equipped` with the whole selection, each
 * unit with its row.
 *
 * The course travels in the `?course=` query param (same convention as the accounting
 * inventory page); the route itself carries no course segment. Without it, or outside a
 * student session, the page asks for nothing: it explains what is missing (a course to
 * choose, a student account) instead of a load error that a retry could never fix.
 */
@Component({
  selector: 'app-my-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCallout,
    GenericSkeleton,
    AccountingLoadErrorComponent,
    EconomyInventoryComponent,
    TPipe,
  ],
  templateUrl: './my-inventory-page.component.html',
  styleUrl: './my-inventory-page.component.css',
})
export class MyInventoryPageComponent {
  /** A menu can supply its course without changing the current route. */
  readonly embeddedCourseId = input('');
  private readonly data = inject(CourseAccountingService);
  private readonly api = inject(AccountingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Same rule as the world HUD: only a real student session reads the backpack.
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
  /** Accounting of the course, as the wallet reads it; nothing is asked while blocked. */
  private readonly accounting = this.data.courseAccounting(() =>
    this.blocked() ? undefined : this.courseId(),
  );
  protected readonly course = this.accounting.value;
  /** The courses are read and the one in the link is not among them: nothing would ever load. */
  protected readonly notEnrolled = computed(
    () =>
      !this.blocked() &&
      this.data.enrollments.hasValue() &&
      !this.data.courses().some(course => course.courseId === this.courseId()),
  );
  /** Why the backpack could not be read: no account yet, forbidden or unavailable. */
  protected readonly loadError = computed(() => {
    const error = this.accounting.error() ?? this.data.enrollments.error();
    return error ? toAccountingLoadError(error) : undefined;
  });

  /** True while the equipment is being saved. */
  protected readonly saving = signal(false);
  /** Message key of the last save that did not go through; cleared when the course changes. */
  protected readonly saveError = linkedSignal<string, string | null>({
    source: () => this.courseId(),
    computation: () => null,
  });

  protected reload(): void {
    this.data.enrollments.reload();
    this.accounting.reload();
  }

  /**
   * Saves the whole selection of the backpack, each unit with its row, like the wallet does.
   * The answer says which units are equipped now and in which row; rejected ones go back to
   * their group with a message. A failed save reads the inventory again.
   */
  protected saveEquipment(items: BackendEquipSelectionItem[]): void {
    const courseId = this.courseId();
    if (!courseId || this.blocked()) return;
    this.saving.set(true);
    this.saveError.set(null);
    this.api
      .replaceMyEquipment(courseId, items)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.saving.set(false);
          // The student moved to another course while this one was saving.
          if (this.courseId() !== courseId) return;
          if (result.rejected.length > 0) {
            this.saveError.set(equipmentRejectionKey(result.rejected));
          }
          this.accounting.applyEquipped(result.items);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (this.courseId() !== courseId) return;
          this.saveError.set(equipmentSaveErrorKey(error));
          this.accounting.reloadItems();
        },
      });
  }
}
