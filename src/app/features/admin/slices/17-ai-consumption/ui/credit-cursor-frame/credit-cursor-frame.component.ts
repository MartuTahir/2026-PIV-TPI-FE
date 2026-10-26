import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ConsumptionProblem, describeConsumptionError } from '../../data-access/consumption-error';
import { formatUsd } from '../../data-access/decimal-usd';
import { ConsumptionStateComponent } from '../consumption-state/consumption-state.component';

const STATUS_UNAUTHENTICATED = 401;
const STATUS_FORBIDDEN = 403;
const STATUS_INVALID = 422;

/**
 * Frame of a list read page after page with the cursor of the service: the first load, the
 * failure, the empty answer, the "load more" button and how many rows are loaded. When it was read
 * is said only with `showAsOf`: the summary already says it for the account.
 * The rows are projected. There is no total nor page number: the service does not give them.
 *
 * A failure with rows already loaded keeps them on screen and says so beside a retry; a failure
 * without rows uses the shared state of the AI consumption screens. A denied access never shows
 * rows: the list empties them first.
 */
@Component({
  selector: 'app-credit-cursor-frame',
  imports: [DatePipe, GenericButton, GenericCallout, ConsumptionStateComponent, TPipe],
  templateUrl: './credit-cursor-frame.component.html',
  styleUrl: './credit-cursor-frame.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditCursorFrameComponent {
  protected readonly i18n = inject(I18nPort);

  /** Rows loaded so far. */
  readonly count = input.required<number>();
  /** Whether a page is being read. */
  readonly loading = input(false);
  /** Failure of the last page; null when there is none. */
  readonly problem = input<ConsumptionProblem | null>(null);
  /** When the service read the last page; null before the first one arrives. */
  readonly asOf = input<string | null>(null);
  /** Whether to say when the list was read: the technical lists may be read at another time. */
  readonly showAsOf = input(false);
  /** Cursor of the next page; null when there are no more. */
  readonly nextCursor = input<string | null>(null);
  /** Title of the empty answer. */
  readonly emptyTitleKey = input.required<string>();
  /** Description of the empty answer. */
  readonly emptyDescriptionKey = input.required<string>();

  /** The admin asked for the next page. */
  readonly more = output<void>();
  /** The admin asked to read the failed page again. */
  readonly retry = output<void>();

  /** Whether nothing arrived yet for the query on display. */
  protected readonly firstLoad = computed(() => this.loading() && this.asOf() === null);

  /**
   * Whether the failure is told beside the list, with a retry, instead of the shared state: when
   * rows stay on screen, and after a 422 (a stale cursor), whose retry starts again from the first
   * page. The shared state offers no retry for a 422, which would leave the admin stuck after an
   * empty page.
   */
  protected readonly failedWithRows = computed(() => {
    const problem = this.problem();
    return problem !== null && (this.count() > 0 || problem.status === STATUS_INVALID);
  });

  /** Whether the failure denies the access, which no retry fixes. */
  protected readonly denied = computed(() => {
    const status = this.problem()?.status;
    return status === STATUS_UNAUTHENTICATED || status === STATUS_FORBIDDEN;
  });

  /** Message of a failure with rows on screen. */
  protected readonly failureText = computed(() => {
    const problem = this.problem();
    return problem
      ? describeConsumptionError(problem, amount => formatUsd(amount, this.i18n.locale()))
      : null;
  });
}
