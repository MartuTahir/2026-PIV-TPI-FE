import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButtonStyle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import type { ReportReason, ReportTargetType } from '../../data-access/community.models';
import { describeCommunityFailure } from '../../data-access/community.errors';
import { CommunityService } from '../../data-access/community.service';
import { formatCommunityDate, reasonLabelKey, reasonTone } from '../../data-access/community.view';
import { ModerationDecisionModalComponent } from '../moderation-decision-modal/moderation-decision-modal.component';

/**
 * Notice the thread shows in place of a piece of content that moderation hid. It carries
 * the reason, who hid it, and — for moderators and professors — the action that puts the
 * content back, which goes through the same reasoning as hiding it.
 *
 * The host only has to render it where the content would have been and say whether the
 * reader may restore.
 */
@Component({
  selector: 'app-community-hidden-content-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButtonStyle, ModerationDecisionModalComponent, TPipe],
  template: `
    <section class="hidden-notice" [attr.aria-label]="'community.hidden.badge' | t">
      <div class="hidden-head">
        <generic-badge tone="neutral">{{ 'community.hidden.badge' | t }}</generic-badge>
        @if (reason()) {
          <generic-badge [tone]="tone()">{{ reasonLabel() }}</generic-badge>
        }
      </div>

      <p class="hidden-reason">{{ reasonLine() }}</p>

      <div class="hidden-foot">
        <span class="hidden-byline">{{ byline() }}</span>
        @if (canRestore()) {
          <button genericButton type="button" variant="secondary" (click)="askRestore()">
            {{ 'community.hidden.restore' | t }}
          </button>
        }
      </div>
    </section>

    <app-community-moderation-decision-modal
      [(open)]="restoreOpen"
      decision="restore"
      [author]="author()"
      [quoted]="quoted()"
      [submitting]="submitting()"
      [errorKey]="errorKey()"
      (confirmed)="restore($event)"
    />
  `,
  styleUrl: './hidden-content-notice.component.css',
})
export class HiddenContentNoticeComponent {
  private readonly community = inject(CommunityService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  /** Cohort the hidden content belongs to. */
  readonly cohortId = input.required<string>();

  /** Kind of the hidden content. */
  readonly targetType = input.required<ReportTargetType>();

  /** Identifier of the hidden content. */
  readonly targetId = input.required<string>();

  /** Report the moderation closed, when the host knows it. */
  readonly reportId = input<string | null>(null);

  /** Reason of the report, shown as a badge. */
  readonly reason = input<ReportReason | null>(null);

  /** Explanation moderation left, when the backend exposes it. */
  readonly reasonText = input<string | null>(null);

  /** Author of the hidden content, for the restore dialog. */
  readonly author = input<string | null>(null);

  /** Hidden content itself, for the restore dialog. */
  readonly quoted = input<string | null>(null);

  /** Who hid the content, when the host knows it. */
  readonly moderatorName = input<string | null>(null);

  /** When the content was hidden, when the host knows it. */
  readonly hiddenAt = input<string | null>(null);

  /** Whether the reader may put the content back. */
  readonly canRestore = input(false);

  /** Emitted once the backend restored the content. */
  readonly restored = output<void>();

  protected readonly restoreOpen = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  /** Toast left behind by a restore, dismissed when the host screen goes away. */
  private toastId: string | null = null;

  protected readonly tone = computed(() => {
    const reason = this.reason();
    return reason ? reasonTone(reason) : 'neutral';
  });

  protected readonly reasonLabel = computed(() => {
    const reason = this.reason();
    return reason ? this.message(reasonLabelKey(reason)) : '';
  });

  /** Line under the badges: the moderation reason, when there is one. */
  protected readonly reasonLine = computed(() => {
    const text = this.reasonText();
    return text
      ? this.message('community.hidden.reasonWithText', { reason: text })
      : this.message('community.hidden.reason');
  });

  /** Who hid the content and when, with the parts the host could not provide left out. */
  protected readonly byline = computed(() => {
    const name = this.moderatorName();
    const date = formatCommunityDate(this.hiddenAt(), this.i18n.locale());
    if (name && date) return this.message('community.hidden.by', { name, date });
    if (name) return this.message('community.hidden.byName', { name });
    if (date) return this.message('community.hidden.byDate', { date });
    return '';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.toastId) this.toast.dismiss(this.toastId);
    });
  }

  protected askRestore(): void {
    this.errorKey.set(null);
    this.restoreOpen.set(true);
  }

  /** Puts the content back and closes the report as dismissed. */
  protected restore(reason: string): void {
    this.submitting.set(true);
    this.errorKey.set(null);
    this.community
      .moderate(this.targetType(), this.targetId(), {
        action: 'RESTORE',
        reason,
        reportId: this.reportId(),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.restoreOpen.set(false);
          this.toastId = this.toast.success(this.i18n.t('community.toast.restored'));
          this.restored.emit();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.errorKey.set(describeCommunityFailure(error, 'restore'));
        },
      });
  }

  /** Translates with the active language as the reactivity anchor of the computed. */
  private message(key: string, params?: Record<string, string>): string {
    this.i18n.lang();
    return this.i18n.t(key, params);
  }
}
