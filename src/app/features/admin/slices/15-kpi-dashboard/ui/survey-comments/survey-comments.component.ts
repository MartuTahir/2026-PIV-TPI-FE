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

  /** How many comments the last page added, for the screen reader; 0 until a page is asked for. */
  protected readonly added = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Comments there were when a page was asked for, or null: the first new one gets the focus. */
  private focusFrom: number | null = null;

  constructor() {
    effect(() => {
      const total = this.comments().length;
      const from = this.focusFrom;
      if (from === null || total <= from) return;
      this.focusFrom = null;
      this.added.set(total - from);
      // The button the person pressed goes away with the last page: without this the focus falls to the body.
      afterNextRender(
        () => this.host.nativeElement.querySelectorAll<HTMLElement>('li')[from]?.focus(),
        { injector: this.injector },
      );
    });
  }

  protected ask(output: OutputEmitterRef<void>): void {
    this.focusFrom = this.comments().length;
    output.emit();
  }
}
