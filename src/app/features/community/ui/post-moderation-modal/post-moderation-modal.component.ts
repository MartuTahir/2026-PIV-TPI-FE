import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericModal,
  GenericTextarea,
  type CurrentButtonVariant,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  MAX_MODERATION_REASON_LENGTH,
  type PostModerationAction,
} from '../../data-access/community.models';

/**
 * Action the dialog can ask a reason for. Featuring is one backend action (`FEATURE` toggles
 * it), but the dialog words turning it on and off differently.
 */
export type PostModerationDialogAction = PostModerationAction | 'FEATURE' | 'UNFEATURE';

/**
 * Confirmation dialog of a moderation action on a question (close, reopen, lock, unlock,
 * feature, unfeature): the
 * backend requires a reason for every moderation action and records it in the audit log,
 * so the moderator has to write one before the action runs.
 */
@Component({
  selector: 'app-community-post-moderation-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButtonStyle,
    GenericCallout,
    GenericModal,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-modal
      [open]="open()"
      (openChange)="open.set($event)"
      (closed)="reset()"
      size="sm"
      [title]="titleKey() | t"
    >
      <div class="post-moderation">
        <p class="post-moderation-body">{{ bodyKey() | t }}</p>

        @if (errorKey(); as key) {
          <generic-callout tone="danger">{{ key | t }}</generic-callout>
        }

        <generic-textarea
          [label]="'community.postModeration.reasonLabel' | t"
          [hint]="'community.postModeration.reasonHint' | t"
          [required]="true"
          [maxLength]="maxReasonLength"
          [showCount]="true"
          [rows]="3"
          [disabled]="submitting()"
          [error]="reasonError()"
          [(value)]="reason"
        />
      </div>

      <div footer class="post-moderation-actions">
        <button genericButton type="button" variant="secondary" (click)="open.set(false)">
          {{ 'community.postModeration.cancel' | t }}
        </button>
        <button
          genericButton
          type="button"
          [variant]="confirmVariant()"
          [disabled]="submitting()"
          (click)="confirm()"
        >
          {{ confirmKey() | t }}
        </button>
      </div>
    </generic-modal>
  `,
  styleUrl: './post-moderation-modal.component.css',
})
export class PostModerationModalComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the dialog is on screen. */
  readonly open = model(false);

  /** Action the moderator is confirming. */
  readonly action = input.required<PostModerationDialogAction>();

  /** Whether the action is being sent. */
  readonly submitting = input(false);

  /** i18n key of a failure the backend answered, or `null` when there is none. */
  readonly errorKey = input<string | null>(null);

  /** Reason the moderator wrote; the host runs the action with it. */
  readonly confirmed = output<string>();

  protected readonly maxReasonLength = MAX_MODERATION_REASON_LENGTH;
  protected readonly reason = signal('');

  /** Set on the first confirm; from then on the error follows what is in the box. */
  private readonly attempted = signal(false);

  protected readonly titleKey = computed(() => `community.postModeration.title.${this.action()}`);
  protected readonly bodyKey = computed(() => `community.postModeration.body.${this.action()}`);
  protected readonly confirmKey = computed(
    () => `community.postModeration.confirm.${this.action()}`,
  );

  protected readonly confirmVariant = computed<CurrentButtonVariant>(() =>
    this.action() === 'LOCK' ? 'danger' : 'primary',
  );

  protected readonly reasonError = computed(() => {
    if (!this.attempted() || this.reason().trim()) return '';
    this.i18n.lang();
    return this.i18n.t('community.postModeration.reasonRequired');
  });

  /** Validates the reason and hands it to the host. */
  protected confirm(): void {
    this.attempted.set(true);
    if (this.reasonError()) return;
    this.confirmed.emit(this.reason().trim());
  }

  /** Clears the reason so the next action starts empty. */
  protected reset(): void {
    this.attempted.set(false);
    this.reason.set('');
  }
}
