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
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import { AssistantTokenCapsRequest } from '../../data-access/assistant-token-caps.models';
import {
  AssistantTokenCapsService,
  AssistantTokenCapsWriteError,
} from '../../data-access/assistant-token-caps.service';
import { AssistantUsageBudgetRequest } from '../../data-access/assistant-usage-budget.models';
import {
  AssistantUsageBudgetService,
  AssistantUsageBudgetWriteError,
} from '../../data-access/assistant-usage-budget.service';
import { AssistantTokenCapsSectionComponent } from '../../ui/assistant-token-caps-section/assistant-token-caps-section.component';
import { AssistantUsageBudgetSectionComponent } from '../../ui/assistant-usage-budget-section/assistant-usage-budget-section.component';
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
    AssistantUsageBudgetSectionComponent,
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
      @if (canReadBudget()) {
        <app-assistant-usage-budget-section
          [budget]="storedBudget()"
          [loading]="budget.isLoading()"
          [loadFailed]="!!budget.error()"
          [loadStatus]="budgetErrorStatus()"
          [saving]="budgetSaving()"
          [readOnly]="!canEditBudget()"
          (saveBudget)="saveBudget($event)"
          (retry)="budget.reload()"
        />
      }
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
  private readonly budgetSection = viewChild(AssistantUsageBudgetSectionComponent);
  private readonly budgetService = inject(AssistantUsageBudgetService);
  private readonly permissions = inject(PermissionsService);
  private leaveUrl: string | null = null;
  private leaveConfirmed = false;

  /** Route parameter: the practical challenge whose rubric is edited. */
  readonly challengeId = input.required<string>();

  /** The rubric or the caps hold an unsaved draft, or a save is in flight. */
  readonly hasUnsavedChanges = computed(() => {
    const tab = this.rubricTab();
    const caps = this.capsSection();
    return (
      this.capsSaving() ||
      this.budgetSaving() ||
      !!caps?.dirty() ||
      !!this.budgetSection()?.dirty() ||
      (!!tab && (tab.pendingChanges() > 0 || tab.saving()))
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

  /** The viewer may read and may change the turn and step budget (rubric read and write). */
  readonly canReadBudget = computed(() => this.permissions.can('readAssistantUsageBudget'));
  readonly canEditBudget = computed(() => this.permissions.can('editAssistantUsageBudget'));

  /** Turn and step budget of the challenge; read once the id is known and the viewer may read it. */
  protected readonly budget = this.budgetService.budget(() =>
    this.canReadBudget() ? this.challengeId() : undefined,
  );

  /** The stored budget, or nothing while it loads or failed. */
  readonly storedBudget = computed(() =>
    this.budget.hasValue() ? this.budget.value() : undefined,
  );

  /** HTTP status of a failed budget read (403, 404), or null. */
  readonly budgetErrorStatus = computed(() => {
    const error = this.budget.error();
    return error ? errorStatus(error) : null;
  });

  /** A budget save is in flight. */
  readonly budgetSaving = signal(false);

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

  /** Saves the turn and step budget; attempts already open keep the budget they froze. */
  saveBudget(request: AssistantUsageBudgetRequest): void {
    if (this.budgetSaving()) return;
    this.budgetSaving.set(true);
    this.budgetService
      .save(this.challengeId(), request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.budgetSaving.set(false);
          this.budget.set(saved);
          this.toast.success(this.i18n.t('assistantUsageBudget.saved'));
        },
        error: (failure: unknown) => {
          this.budgetSaving.set(false);
          const status = failure instanceof AssistantUsageBudgetWriteError ? failure.status : 0;
          const key =
            status === 403
              ? 'assistantUsageBudget.errors.forbidden'
              : status === 404
                ? 'assistantUsageBudget.errors.notFound'
                : 'assistantUsageBudget.errors.save';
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
