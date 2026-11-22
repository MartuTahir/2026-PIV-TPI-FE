import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { RetestBatch, isOutdated } from '../../data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../data-access/challenge-retest.service';
import { batchNotice } from '../../data-access/challenge-retest.view';

/**
 * Tells the professor, on the screen where the tests are edited, how the retest of the challenge stands: a batch
 * that is running, waiting for the AI authorization or ready to confirm, or else how many submitted attempts were
 * graded with tests or a rubric the challenge no longer has. Either way it leads to the retest page.
 *
 * It compares when the screen opens and after each save: there is no webhook, the backend compares the tests each
 * attempt was graded with against the ones the challenge has now. An open batch is read again by itself while it
 * runs. It shows nothing while it reads, when the challenge has no submitted attempt and when the read fails, so it
 * never gets in the way of editing.
 */
@Component({
  selector: 'tpi-retest-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButtonStyle, GenericCallout, RouterLink, TPipe],
  template: `
    @if (openNotice(); as notice) {
      <generic-callout
        [tone]="notice.tone"
        [title]="'challengeRetest.notice.batchTitle' | t"
        [live]="notice.tone !== 'info'"
      >
        {{ notice.key | t: notice.params }}
        <a
          action
          genericButton
          variant="secondary"
          [routerLink]="['/challenges', 'practical', 'retest', challengeId()]"
          [queryParams]="{ batch: notice.batchId }"
        >
          {{ 'challengeRetest.notice.openBatch' | t }}
        </a>
      </generic-callout>
    } @else if (outdated() > 0) {
      <generic-callout tone="warning" [title]="'challengeRetest.notice.title' | t" [live]="true">
        {{ bodyKey() | t: { count: outdated() } }}
        <a
          action
          genericButton
          variant="secondary"
          [routerLink]="['/challenges', 'practical', 'retest', challengeId()]"
        >
          {{ 'challengeRetest.notice.action' | t }}
        </a>
      </generic-callout>
    } @else if (hasCandidates() && !dirty()) {
      <a
        genericButton
        variant="link"
        size="sm"
        [routerLink]="['/challenges', 'practical', 'retest', challengeId()]"
      >
        {{ 'challengeRetest.notice.open' | t }}
      </a>
    }
  `,
})
export class RetestNoticeComponent {
  private readonly service = inject(ChallengeRetestService);
  private readonly destroyRef = inject(DestroyRef);
  private reading?: Subscription;
  private watching?: Subscription;

  /** The challenge whose attempts are compared. */
  readonly challengeId = input.required<string>();

  /** Bumped by the screen each time a save finishes, so the comparison is read again. */
  readonly revision = input(0);

  /** Whether the screen holds changes that were not saved: the backend compares the saved tests only. */
  readonly dirty = input(false);

  /** How many eligible attempts were graded with older tests or an older rubric. */
  protected readonly outdated = signal(0);

  /** Whether the challenge has any submitted attempt to retest: without one there is nothing to open. */
  protected readonly hasCandidates = signal(false);

  /** The batch of the challenge that was not confirmed yet, if any. */
  private readonly openBatch = signal<RetestBatch | null>(null);

  /** What the open batch needs the professor to know, or null when there is none. */
  protected readonly openNotice = computed(() => {
    const batch = this.openBatch();
    return batch === null ? null : batchNotice(batch);
  });

  /** Body of the callout, with the singular when only one attempt is outdated. */
  protected readonly bodyKey = computed(() =>
    this.outdated() === 1 ? 'challengeRetest.notice.bodyOne' : 'challengeRetest.notice.body',
  );

  constructor() {
    effect(() => {
      const id = this.challengeId();
      this.revision();
      untracked(() => this.read(id));
    });
  }

  private read(id: string): void {
    this.reading?.unsubscribe();
    this.watching?.unsubscribe();
    this.outdated.set(0);
    this.hasCandidates.set(false);
    this.openBatch.set(null);
    if (!id) {
      return;
    }
    this.reading = this.service
      .candidates(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.hasCandidates.set(response.candidates.length > 0);
          this.outdated.set(
            response.candidates.filter(candidate => isOutdated(candidate, true)).length,
          );
          if (response.candidates.length > 0) {
            this.watchOpenBatch(id);
          }
        },
        error: () => {
          this.outdated.set(0);
          this.hasCandidates.set(false);
        },
      });
  }

  private watchOpenBatch(id: string): void {
    this.watching = this.service
      .watchOpenBatch(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: batch => this.openBatch.set(batch),
        error: () => this.openBatch.set(null),
      });
  }
}
