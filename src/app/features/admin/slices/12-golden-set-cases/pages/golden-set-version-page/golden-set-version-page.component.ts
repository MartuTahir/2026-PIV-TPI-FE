import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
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

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';
import {
  failureAnswer,
  GoldenSetCase,
  MAX_CASES,
  MIN_CASES,
  scoresComplete,
} from '../../../../../course-calibration/data-access/calibration.models';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import {
  GOLDEN_SET_CASES_PATH,
  versionTone,
} from '../golden-set-cases-page/golden-set-cases-page.component';

/** How long a case excerpt is in the list. */
const EXCERPT_LENGTH = 120;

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
export class GoldenSetVersionPageComponent {
  private readonly service = inject(InstitutionalGoldenSetsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly versionId = input.required<string>();

  readonly minCases = MIN_CASES;
  readonly maxCases = MAX_CASES;
  readonly backHref = GOLDEN_SET_CASES_PATH;
  readonly detail = this.service.detailResource(() => this.versionId());

  readonly pending = signal<Pending | null>(null);
  readonly busy = signal(false);
  /** Why the last action failed, already readable; null when nothing failed. */
  readonly problem = signal<string | null>(null);

  readonly casesBase = computed(
    () => `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(this.versionId())}/cases`,
  );
  /** Unknown (null) while loading or after a failed load: nothing is editable until it is known. */
  readonly state = computed(() => this.detail.value()?.state ?? null);
  /** The badge tone of the state, the same one the list shows. */
  readonly tone = computed(() => {
    const state = this.state();
    return state ? versionTone(state) : 'neutral';
  });
  readonly cases = computed(() => this.detail.value()?.cases ?? []);
  readonly editable = computed(() => this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.state() === 'PUBLISHED');
  readonly canAdd = computed(() => this.editable() && this.cases().length < MAX_CASES);
  readonly incomplete = computed(
    () => this.cases().filter(item => !scoresComplete(item.reference_scores)).length,
  );
  readonly countOk = computed(
    () => this.cases().length >= MIN_CASES && this.cases().length <= MAX_CASES,
  );
  readonly canPublish = computed(
    () => this.editable() && this.countOk() && this.incomplete() === 0,
  );
  readonly confirmOpen = computed(() => this.pending() !== null);
  readonly removing = computed(() => {
    const pending = this.pending();
    return pending?.kind === 'remove' ? pending.item : null;
  });

  /** @returns the first student message of the case, shortened */
  excerptOf(item: GoldenSetCase): string {
    const message = item.transcript.find(entry => entry.role === 'STUDENT') ?? item.transcript[0];
    const text = message?.content.trim() ?? '';
    return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text;
  }

  isComplete(item: GoldenSetCase): boolean {
    return scoresComplete(item.reference_scores);
  }

  reload(): void {
    this.detail.reload();
  }

  askRemove(item: GoldenSetCase): void {
    this.problem.set(null);
    this.pending.set({ kind: 'remove', item });
  }

  /** Publishing is confirmed: it expires the institutional calibrations of the family. */
  requestPublish(): void {
    this.problem.set(null);
    if (!this.canPublish()) {
      this.problem.set(
        this.i18n.t(
          this.countOk()
            ? 'courses.calibration.goldenSetEditor.errors.incompleteScores'
            : 'courses.calibration.goldenSetEditor.errors.caseCount',
          { min: MIN_CASES, max: MAX_CASES },
        ),
      );
      return;
    }
    this.pending.set({ kind: 'publish' });
  }

  cancelPending(): void {
    this.pending.set(null);
  }

  /** Runs what the dialog asked about; while another action runs, the dialog stays open. */
  confirmPending(): void {
    const pending = this.pending();
    if (!pending || this.busy()) {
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
        this.problem.set(this.describe(failure, conflictKey));
      },
    });
  }

  /** A 409 is the action's own conflict; a 403 is a missing role; anything else is generic. */
  private describe(failure: unknown, conflictKey: string): string {
    const status = failureAnswer(failure)?.status;
    return this.i18n.t(
      status === 409
        ? conflictKey
        : status === 403
          ? 'admin.goldenSetCases.errors.forbidden'
          : 'admin.goldenSetCases.errors.generic',
    );
  }
}
