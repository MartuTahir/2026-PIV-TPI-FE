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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';
import {
  GoldenSetCase,
  isNotFound,
} from '../../../../../course-calibration/data-access/calibration.models';
import { GoldenSetVersionView } from '../../../../../course-calibration/pages/golden-set-editor-page/golden-set-version-view';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import { describeGoldenSetFailure } from '../../golden-set-failure';
import {
  GOLDEN_SET_CASES_PATH,
  versionTone,
} from '../golden-set-cases-page/golden-set-cases-page.component';

/** What the admin asked to confirm: publishing the draft or removing one of its cases. */
type Pending = { kind: 'publish' } | { kind: 'remove'; item: GoldenSetCase };

/**
 * One version of the institutional golden set (`/admin/llm/golden-set/cases/:versionId`): its
 * cases with whether each one has every reference score, and the actions of a draft (add, edit or
 * remove cases, publish) or of a published version (create the next one). Publishing is confirmed,
 * because it expires the institutional calibrations that used the family.
 */
@Component({
  selector: 'app-golden-set-version-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './golden-set-version-page.component.html',
  styleUrl: './golden-set-version-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetVersionPageComponent extends GoldenSetVersionView {
  private readonly service = inject(InstitutionalGoldenSetsService);
  private readonly permissions = inject(PermissionsService);

  readonly canManage = computed(() => this.permissions.can('manageInstitutionalGoldenSet'));
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly versionId = input.required<string>();

  readonly backHref = GOLDEN_SET_CASES_PATH;
  readonly detail = this.service.detailResource(() => this.versionId());

  readonly pending = linkedSignal<Pending | null>(() => {
    this.canManage();
    return null;
  });
  readonly busy = signal(false);
  /** Why the last action failed, already readable; null when nothing failed. */
  readonly problem = signal<string | null>(null);

  readonly casesBase = computed(
    () => `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(this.versionId())}/cases`,
  );
  /** The badge tone of the state, the same one the list shows. */
  readonly tone = computed(() => {
    const state = this.state();
    return state ? versionTone(state) : 'neutral';
  });
  readonly editable = computed(() => this.canManage() && this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.canManage() && this.state() === 'PUBLISHED');
  /** The version does not exist (404): deleted by someone else, or an old link. */
  readonly missing = computed(() => !this.detail.value() && isNotFound(this.detail.error()));
  readonly confirmOpen = computed(() => this.pending() !== null);
  readonly removing = computed(() => {
    const pending = this.pending();
    return pending?.kind === 'remove' ? pending.item : null;
  });

  askRemove(item: GoldenSetCase): void {
    if (!this.editable()) return;
    this.problem.set(null);
    this.pending.set({ kind: 'remove', item });
  }

  /** Publishing is confirmed: it expires the institutional calibrations of the family. */
  requestPublish(): void {
    if (!this.editable() || this.busy()) return;
    const blocker = this.publishBlocker();
    this.problem.set(blocker);
    if (!blocker) {
      this.pending.set({ kind: 'publish' });
    }
  }

  cancelPending(): void {
    this.pending.set(null);
  }

  /** Runs what the dialog asked about; while another action runs, the dialog stays open. */
  confirmPending(): void {
    const pending = this.pending();
    if (!this.editable() || !pending || this.busy()) {
      return;
    }
    this.pending.set(null);
    if (pending.kind === 'publish') {
      this.run(this.service.publish(this.versionId()), () => {
        this.toast.success(this.i18n.t('admin.goldenSetCases.version.published'));
        this.detail.reload();
      });
    } else {
      const order = pending.item.order + 1;
      this.run(this.service.deleteCase(this.versionId(), pending.item.id), () => {
        this.toast.success(
          this.i18n.t('courses.calibration.goldenSetEditor.toast.removed', { order }),
        );
        this.detail.reload();
      });
    }
  }

  createNextVersion(): void {
    if (!this.canCreateNext() || this.busy()) return;
    this.problem.set(null);
    this.run(
      this.service.nextVersion(this.versionId()),
      created => {
        void this.router.navigateByUrl(
          `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(created.id)}`,
        );
      },
      'admin.goldenSetCases.errors.nextConflict',
    );
  }

  /** @param conflictKey what a 409 means for this action, when it is not a stale version */
  private run<T>(
    request: Observable<T>,
    done: (value: T) => void,
    conflictKey = 'admin.goldenSetCases.errors.stale',
  ): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set(false);
        done(value);
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.problem.set(describeGoldenSetFailure(failure, this.i18n, conflictKey));
      },
    });
  }
}
