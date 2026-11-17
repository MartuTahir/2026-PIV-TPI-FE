import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PageComponent } from '../../../../../core/layout/page/page.component';
import { LeaveConfirmable } from '../../../../../core/guards/unsaved-changes.guard';
import { ToastService } from '../../../../../core/services/toast.service';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { AssistantTokenCapsRequest } from '../../data-access/assistant-token-caps.models';
import {
  AssistantTokenCapsService,
  AssistantTokenCapsWriteError,
} from '../../data-access/assistant-token-caps.service';
import { AssistantTokenCapsSectionComponent } from '../../ui/assistant-token-caps-section/assistant-token-caps-section.component';
import { LlmGradingRubricTabComponent } from '../llm-grading-rubric-tab/llm-grading-rubric-tab.component';

/**
 * The LLM grading rubric of a practical challenge, on a screen of its own.
 *
 * The roadmap node editor links here when the AI corrector has no rubric yet. A theoretical
 * challenge does not use this screen: its open answers carry their own AI correction.
 */
@Component({
  selector: 'app-challenge-rubric-page',
  imports: [
    AssistantTokenCapsSectionComponent,
    GenericConfirmModal,
    LlmGradingRubricTabComponent,
    PageComponent,
    TPipe,
  ],
  template: `
    <app-page
      [title]="'challengeRubricPage.title' | t"
      [subtitle]="'challengeRubricPage.subtitle' | t"
      [backLink]="backLink()"
      [focusTitle]="true"
    >
      <app-llm-grading-rubric-tab [challengeId]="challengeId()" />
      <app-assistant-token-caps-section
        [caps]="storedCaps()"
        [loading]="caps.isLoading()"
        [loadFailed]="!!caps.error()"
        [loadStatus]="capsErrorStatus()"
        [saving]="capsSaving()"
        (saveCaps)="saveCaps($event)"
        (retry)="caps.reload()"
      />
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly capsService = inject(AssistantTokenCapsService);
  private readonly rubricTab = viewChild(LlmGradingRubricTabComponent);
  private readonly capsSection = viewChild(AssistantTokenCapsSectionComponent);
  private leaveUrl: string | null = null;
  private leaveConfirmed = false;

  /** Route parameter: the practical challenge whose rubric is edited. */
  readonly challengeId = input.required<string>();

  /** The rubric or the caps hold an unsaved draft, or a save is in flight. */
  readonly hasUnsavedChanges = computed(() => {
    const tab = this.rubricTab();
    const caps = this.capsSection();
    return (
      this.capsSaving() || !!caps?.dirty() || (!!tab && (tab.pendingChanges() > 0 || tab.saving()))
    );
  });

  /** Assistant token caps of the challenge; read once the id is known. */
  protected readonly caps = this.capsService.caps(() => this.challengeId());

  /** The stored caps, or nothing while they load or failed. */
  readonly storedCaps = computed(() => (this.caps.hasValue() ? this.caps.value() : undefined));

  /** HTTP status of a failed caps read (403 without rubric permission, 404 unknown challenge), or null. */
  readonly capsErrorStatus = computed(() => {
    const error = this.caps.error();
    return error ? errorStatus(error) : null;
  });

  /** A caps save is in flight. */
  readonly capsSaving = signal(false);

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

  /** Saves the three assistant token caps; attempts already open keep the caps they froze. */
  saveCaps(request: AssistantTokenCapsRequest): void {
    if (this.capsSaving()) return;
    this.capsSaving.set(true);
    this.capsService
      .save(this.challengeId(), request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.capsSaving.set(false);
          this.caps.set(saved);
          this.toast.success(this.i18n.t('assistantTokenCaps.saved'));
        },
        error: (failure: unknown) => {
          this.capsSaving.set(false);
          const status = failure instanceof AssistantTokenCapsWriteError ? failure.status : 0;
          const key =
            status === 403
              ? 'assistantTokenCaps.errors.forbidden'
              : status === 404
                ? 'assistantTokenCaps.errors.notFound'
                : 'assistantTokenCaps.errors.save';
          this.toast.error(this.i18n.t(key));
        },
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
