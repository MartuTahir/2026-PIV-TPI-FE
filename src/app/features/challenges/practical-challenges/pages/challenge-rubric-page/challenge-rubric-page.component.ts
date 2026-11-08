import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { PageComponent } from '../../../../../core/layout/page/page.component';
import { LeaveConfirmable } from '../../../../../core/guards/unsaved-changes.guard';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { LlmGradingRubricTabComponent } from '../llm-grading-rubric-tab/llm-grading-rubric-tab.component';

/**
 * The LLM grading rubric of a practical challenge, on a screen of its own.
 *
 * The roadmap node editor links here when the AI corrector has no rubric yet. A theoretical
 * challenge does not use this screen: its open answers carry their own AI correction.
 */
@Component({
  selector: 'app-challenge-rubric-page',
  imports: [GenericConfirmModal, LlmGradingRubricTabComponent, PageComponent, TPipe],
  template: `
    <app-page
      [title]="'challengeRubricPage.title' | t"
      [subtitle]="'challengeRubricPage.subtitle' | t"
      [backLink]="backLink()"
      [focusTitle]="true"
    >
      <app-llm-grading-rubric-tab [challengeId]="challengeId()" />
    </app-page>

    <generic-confirm-modal
      [(open)]="leaveOpen"
      [title]="'challengeRubricPage.leave.title' | t"
      [message]="'challengeRubricPage.leave.message' | t"
      [confirmLabel]="'challengeRubricPage.leave.confirm' | t"
      [cancelLabel]="'challengeRubricPage.leave.stay' | t"
      (confirmed)="confirmLeave()"
      (cancelled)="cancelLeave()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRubricPageComponent implements LeaveConfirmable {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly rubricTab = viewChild(LlmGradingRubricTabComponent);
  private leaveUrl: string | null = null;
  private leaveConfirmed = false;

  /** Route parameter: the practical challenge whose rubric is edited. */
  readonly challengeId = input.required<string>();

  /** The editor holds an unsaved draft or a save in flight. */
  readonly hasUnsavedChanges = computed(() => {
    const tab = this.rubricTab();
    return !!tab && (tab.pendingChanges() > 0 || tab.saving());
  });

  /** The leave confirmation is open. */
  readonly leaveOpen = signal(false);

  /** The node editor hands back where it came from; the courses list is the safe fallback. */
  readonly backLink = computed(
    () =>
      readChallengeAuthoringContext(this.route.snapshot.queryParamMap).returnUrl ?? ['/courses'],
  );

  constructor() {
    effect(onCleanup => {
      if (!this.hasUnsavedChanges() || typeof window === 'undefined') return;
      const handler = (event: BeforeUnloadEvent): void => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      onCleanup(() => window.removeEventListener('beforeunload', handler));
    });
  }

  /** Holds back a navigation while the rubric has work that was not saved. */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || !this.hasUnsavedChanges()) return true;
    this.leaveUrl = targetUrl;
    this.leaveOpen.set(true);
    return false;
  }

  /** Leaves through the held-back navigation, dropping the draft. */
  confirmLeave(): void {
    const target = this.leaveUrl;
    this.leaveUrl = null;
    this.leaveOpen.set(false);
    if (!target) return;
    this.leaveConfirmed = true;
    void this.router.navigateByUrl(target).finally(() => {
      this.leaveConfirmed = false;
    });
  }

  /** Stays on the page and keeps the draft. */
  cancelLeave(): void {
    this.leaveUrl = null;
    this.leaveOpen.set(false);
  }
}
