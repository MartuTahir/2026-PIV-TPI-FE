import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  pendingReviewCommands,
} from '../../data-access/pending-corrections.service';

/**
 * Where the attempt on screen stands in the professor's queue of corrections: "Pendiente 2 de 7"
 * with the arrows to the neighbours and a way out. It shows only for an attempt that the queue
 * started with, so a review opened any other way looks as before. When the attempt was just
 * corrected it drops out of the pending list; the bar then says so and "next" goes to the one that
 * followed it.
 */
@Component({
  selector: 'app-pending-correction-bar',
  imports: [GenericButton, GenericButtonStyle, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <nav class="bar" [attr.aria-label]="'courses.submissions.queue.nav' | t">
        <div class="steps">
          <button
            genericButton
            variant="quiet"
            size="sm"
            iconOnly
            type="button"
            [disabled]="!previous()"
            [attr.aria-label]="'courses.submissions.queue.previous' | t"
            (click)="open(previous())"
          >
            <generic-icon class="previous-icon" name="chevron" [size]="16" label="" />
          </button>
          <span class="position" role="status">
            @if (total() === 0) {
              {{ 'courses.submissions.queue.none' | t }}
            } @else if (isPending()) {
              {{ 'courses.submissions.queue.position' | t: { number: position(), total: total() } }}
            } @else {
              {{ 'courses.submissions.queue.corrected' | t: { count: total() } }}
            }
          </span>
          <button
            genericButton
            variant="quiet"
            size="sm"
            iconOnly
            type="button"
            [disabled]="!next()"
            [attr.aria-label]="'courses.submissions.queue.next' | t"
            (click)="open(next())"
          >
            <generic-icon name="chevron" [size]="16" label="" />
          </button>
        </div>
        <generic-button variant="ghost" size="sm" (click)="leave()">
          {{ 'courses.submissions.queue.leave' | t }}
        </generic-button>
      </nav>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      padding: var(--space-2) var(--space-3);
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
    }
    .steps {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
    .previous-icon {
      transform: rotate(180deg);
    }
    .position {
      font-variant-numeric: tabular-nums;
      color: var(--tpi-text);
    }
  `,
})
export class PendingCorrectionBarComponent {
  private readonly queue = inject(PendingCorrectionQueue);
  private readonly router = inject(Router);

  /** The attempt the review screen shows. */
  readonly attemptId = input<string | null | undefined>();

  readonly visible = computed(() => this.queue.isMember(this.attemptId()));
  readonly total = computed(() => this.queue.items().length);
  private readonly index = computed(() =>
    this.queue.items().findIndex(item => item.attemptId === this.attemptId()),
  );
  readonly isPending = computed(() => this.index() >= 0);
  readonly position = computed(() => this.index() + 1);

  /** Last place the attempt held in the list: where its neighbours are once it is corrected. */
  private readonly lastIndex = signal(0);

  readonly previous = computed<PendingCorrection | null>(() => {
    const items = this.queue.items();
    const at = this.isPending() ? this.index() : this.lastIndex();
    return items[at - 1] ?? null;
  });

  readonly next = computed<PendingCorrection | null>(() => {
    const items = this.queue.items();
    // A corrected attempt left the list, so the one that followed it now sits where it was.
    return (this.isPending() ? items[this.index() + 1] : items[this.lastIndex()]) ?? null;
  });

  constructor() {
    // Each attempt of the walk re-reads what is pending, so the ones corrected meanwhile drop out.
    effect(() => {
      if (this.visible()) {
        this.attemptId();
        untracked(() => this.queue.refresh());
      }
    });
    effect(() => {
      const index = this.index();
      if (index >= 0) this.lastIndex.set(index);
    });
  }

  open(item: PendingCorrection | null): void {
    if (!item) return;
    const cohortId = this.queue.cohortId();
    void this.router.navigate(pendingReviewCommands(item), {
      queryParams: cohortId ? { cohortId } : {},
      state: { studentName: item.studentName },
    });
  }

  leave(): void {
    const cohortId = this.queue.cohortId();
    this.queue.clear();
    void this.router.navigate(
      cohortId ? ['/courses', cohortId, 'grades', 'submissions'] : ['/courses'],
    );
  }
}
