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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, map } from 'rxjs';

import { GenericButton, GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { isOutdated } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.service';

/** Query parameter the challenge editor adds to the course address it hands the teacher back to. */
export const EDITED_CHALLENGE_PARAM = 'editedChallenge';

/**
 * Tells the professor, back on the course after editing a practical challenge, that the challenge changed and
 * that some submitted attempts were graded with an older version, and offers the screen that recalculates them.
 *
 * It appears only on the way back from the editor (the address carries the edited challenge), only to who may
 * recalculate grades, and only when there is something to recalculate. It shows nothing while it reads or when the
 * read fails, so it never gets in the way of the course. Nothing changes a grade here: the recalculation screen
 * shows what would change first and asks for one confirmation.
 */
@Component({
  selector: 'app-edited-challenge-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButton, GenericButtonStyle, GenericCallout, RouterLink, TPipe],
  styles: `
    .notice-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tpi-space-2, 0.5rem);
    }
  `,
  template: `
    @if (visible()) {
      <generic-callout tone="warning" [title]="'courses.editedChallenge.title' | t">
        {{
          (outdated() === 1
            ? 'courses.editedChallenge.bodyOne'
            : 'courses.editedChallenge.bodyMany'
          ) | t: { count: outdated() }
        }}
        <span action class="notice-actions">
          <a
            genericButton
            variant="primary"
            [routerLink]="['/challenges', 'practical', 'recalculation', challengeId()]"
          >
            {{ 'courses.editedChallenge.action' | t }}
          </a>
          <generic-button variant="ghost" (click)="dismiss()">
            {{ 'courses.editedChallenge.dismiss' | t }}
          </generic-button>
        </span>
      </generic-callout>
    }
  `,
})
export class EditedChallengeNoticeComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(ChallengeRetestService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  private reading?: Subscription;

  /** Whether the teacher may write in this course, as the course layout reads it. */
  readonly canWrite = input(false);

  /** The challenge the editor handed back, from the address; empty when the teacher did not come from it. */
  protected readonly challengeId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get(EDITED_CHALLENGE_PARAM) ?? '')),
    { initialValue: '' },
  );

  /** How many eligible attempts were graded with an older version of the challenge. */
  protected readonly outdated = signal(0);

  /** Whether this teacher may recalculate: nothing is asked of the backend before it is known. */
  private readonly allowed = computed(
    () => this.canWrite() && this.permissions.can('recalculateGrades'),
  );

  protected readonly visible = computed(
    () => this.outdated() > 0 && this.allowed() && this.challengeId() !== '',
  );

  constructor() {
    effect(() => {
      const id = this.challengeId();
      const allowed = this.allowed();
      untracked(() => this.read(allowed ? id : ''));
    });
  }

  /** Closes the notice: the address loses the mark, so a reload does not bring it back. */
  protected dismiss(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [EDITED_CHALLENGE_PARAM]: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private read(id: string): void {
    this.reading?.unsubscribe();
    this.outdated.set(0);
    if (!id) return;
    this.reading = this.service
      .candidates(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response =>
          this.outdated.set(
            response.candidates.filter(candidate => isOutdated(candidate, true)).length,
          ),
        error: () => this.outdated.set(0),
      });
  }
}
