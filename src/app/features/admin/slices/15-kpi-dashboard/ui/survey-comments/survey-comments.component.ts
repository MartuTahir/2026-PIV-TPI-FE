import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  OutputEmitterRef,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { ErrorStateComponent } from '../../../../../../core/ui/error-state/error-state.component';
import { SurveyComment } from '../../data-access/survey-comments.models';

/**
 * The open comments of a survey, anonymous: only the text of each one under the question it
 * answers, in the order given (the service mixes it), with no author, date or number, since any of
 * them would tell apart who wrote it. T02 answers nothing until the survey is closed and enough
 * students answered it, so an empty list is explained instead of shown bare. Presentational: it
 * asks for more or for a retry with outputs and the container does the reading.
 */
@Component({
  selector: 'app-survey-comments',
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './survey-comments.component.html',
  styleUrl: './survey-comments.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyCommentsComponent {
  /** Comments read so far. */
  readonly comments = input.required<SurveyComment[]>();

  /** Whether a page is on its way. */
  readonly loading = input(false);

  /** Whether the last request failed. */
  readonly hasError = input(false);

  /** Whether there may be another page. */
  readonly hasMore = input(false);

  /** Whether the first page already arrived, empty or not. */
  readonly loaded = input(false);

  /** Whether older comments were left out because there were more than could be read. */
  readonly truncated = input(false);

  /** The person asks for the next page. */
  readonly loadMore = output<void>();

  /** The person asks again for the page that failed. */
  readonly retry = output<void>();

  /** The question of the comments, named once above them: every comment of a page answers the same one. */
  protected readonly question = computed(() => this.comments()[0]?.questionText ?? '');

  /**
   * What the last page added and how many are shown now, for the screen reader; null until a page is
   * asked for. The total keeps two equal pages from leaving the same text, which is not announced twice.
   */
  protected readonly announced = signal<{ count: number; total: number } | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Comments there were when a page was asked for, or null: the first new one gets the focus. */
  private readonly focusFrom = signal<number | null>(null);

  constructor() {
    effect(() => {
      // All read up front: the effect must wake up when the retry ends, with comments or without.
      const total = this.comments().length;
      const from = this.focusFrom();
      const failed = this.hasError();
      const loaded = this.loaded();
      if (from === null) return;
      if (failed) {
        // The retry failed again: its button is back, and a pending focus must not fire on a later load.
        this.focusFrom.set(null);
        return;
      }
      if (!loaded) return;
      this.focusFrom.set(null);
      if (total > from) this.announced.set({ count: total - from, total });
      // The button the person pressed goes away (with the last page, or while the retry loads): without
      // this the focus falls to the body. With nothing new it goes to the block, so reading goes on there.
      afterNextRender(
        () =>
          (total > from
            ? this.host.nativeElement.querySelectorAll<HTMLElement>('li')[from]
            : this.host.nativeElement.querySelector<HTMLElement>('.survey-comments')
          )?.focus(),
        { injector: this.injector },
      );
    });
  }

  protected ask(output: OutputEmitterRef<void>): void {
    this.focusFrom.set(this.comments().length);
    output.emit();
  }
}
