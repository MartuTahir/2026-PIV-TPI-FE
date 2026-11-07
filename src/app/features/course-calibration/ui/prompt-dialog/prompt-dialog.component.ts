import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { RequestFailure, RequestPhase } from '../../data-access/platform-ai-request';
import { hasOwnText } from '../../data-access/prompt-parts';
import { AUTHORING_LIMITS } from '../../data-access/rubric-authoring.models';
import { CALIBRATION_HELP } from '../../help-topics';

/**
 * The request to the platform AI: the editable prompt, the wait (which cannot be closed), what is
 * missing per criterion, the block after three insufficient tries with its countdown, and the
 * ready proposal. Its buttons sit on the right.
 */
@Component({
  selector: 'app-prompt-dialog',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericSpinner,
    GenericTextarea,
    HelpHintComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './prompt-dialog.component.html',
  styleUrl: './prompt-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromptDialogComponent {
  readonly phase = input.required<RequestPhase>();
  /** The editable text before the criteria block (all the text when there is no block). */
  readonly promptHead = input('');
  /** The criteria with their weights, read only: it is rebuilt from the criteria of the rubric. */
  readonly criteriaBlock = input('');
  /** The editable text after the criteria block. */
  readonly promptTail = input('');
  readonly attemptsUsed = input(0);
  /** What the AI found missing, with the criterion's name already resolved. */
  readonly missing = input<readonly { name: string; reason: string }[]>([]);
  readonly blockedUntil = input<number | null>(null);
  /** The current time, ticking every second while the dialog is open. */
  readonly now = input(Date.now());
  readonly sentAt = input<number | null>(null);
  readonly failure = input<RequestFailure | null>(null);
  readonly caseCount = input<number>(AUTHORING_LIMITS.defaultCases);

  readonly headChange = output<string>();
  readonly tailChange = output<string>();
  readonly send = output<void>();
  readonly closed = output<void>();
  readonly backToEdit = output<void>();
  readonly fixCriteria = output<void>();
  readonly review = output<void>();
  readonly keepWaiting = output<void>();

  protected readonly help = CALIBRATION_HELP;
  protected readonly limits = AUTHORING_LIMITS;
  protected readonly open = computed(() => this.phase() !== 'closed');
  /** The AI is working or its proposal waits for review: the dialog cannot be dismissed. */
  protected readonly held = computed(() =>
    ['checking', 'proposing', 'ready'].includes(this.phase()),
  );
  /** The teacher wrote something of their own: the locked criteria block alone is not a request. */
  protected readonly hasText = computed(() =>
    hasOwnText({ head: this.promptHead(), tail: this.promptTail() }),
  );
  /**
   * The textareas can take what is left of the limit once the other parts (and the line breaks
   * between them) are counted; never less than nothing.
   */
  protected readonly headMax = computed(() =>
    Math.max(
      0,
      this.limits.userPromptMax - this.criteriaBlock().length - this.promptTail().length - 2,
    ),
  );
  protected readonly tailMax = computed(() =>
    Math.max(
      0,
      this.limits.userPromptMax - this.criteriaBlock().length - this.promptHead().length - 2,
    ),
  );
  protected readonly titleKey = computed(() => `calibrationFlow.prompt.title.${this.phase()}`);

  /** mm:ss until the block ends. */
  protected readonly countdown = computed(() =>
    clock(Math.max(0, (this.blockedUntil() ?? 0) - this.now())),
  );
  /** mm:ss since the prompt was sent. */
  protected readonly elapsed = computed(() =>
    clock(Math.max(0, this.now() - (this.sentAt() ?? this.now()))),
  );
  protected readonly canRetry = computed(() => (this.blockedUntil() ?? 0) <= this.now());

  protected onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}

function clock(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
