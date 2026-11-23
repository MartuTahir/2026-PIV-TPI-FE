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

import { GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { isOutdated } from '../../data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../data-access/challenge-retest.service';

/**
 * Tells the professor, on the screen where the tests are edited, that some submitted attempts were graded with
 * tests or a rubric the challenge no longer has, and leads to the retest page.
 *
 * It compares when the screen opens and after each save: there is no webhook, the backend compares the tests each
 * attempt was graded with against the ones the challenge has now. It shows nothing while it reads, when the
 * challenge has no submitted attempt and when the read fails, so it never gets in the way of editing.
 */
@Component({
  selector: 'tpi-retest-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButtonStyle, GenericCallout, RouterLink, TPipe],
  template: `
    @if (outdated() > 0) {
      <generic-callout tone="warning" [title]="'challengeRetest.notice.title' | t" [live]="true">
        {{ bodyKey() | t: { count: outdated() } }}
        <a
          action
          genericButton
          variant="secondary"
          [routerLink]="['/challenges', 'practical', 'retest', challengeId()]"
          queryParamsHandling="preserve"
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
        queryParamsHandling="preserve"
      >
        {{ 'challengeRetest.notice.open' | t }}
      </a>
    }
  `,
})
export class RetestNoticeComponent {
  private readonly service = inject(ChallengeRetestService);
  private readonly destroyRef = inject(DestroyRef);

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
    this.outdated.set(0);
    this.hasCandidates.set(false);
    if (!id) {
      return;
    }
    this.service
      .candidates(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.hasCandidates.set(response.candidates.length > 0);
          this.outdated.set(
            response.candidates.filter(candidate => isOutdated(candidate, true)).length,
          );
        },
        error: () => {
          this.outdated.set(0);
          this.hasCandidates.set(false);
        },
      });
  }
}
