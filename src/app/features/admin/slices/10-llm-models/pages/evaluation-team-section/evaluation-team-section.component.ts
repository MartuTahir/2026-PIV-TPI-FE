import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GLOBAL_SCOPE,
  ProviderCard,
  toProviderProblem,
} from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import {
  ASSIGNABLE_TEAM_FUNCTIONS,
  EVALUATION_TEAM_FUNCTIONS,
  EvaluationTeamFunction,
  SAME_FAMILY_WARNING,
  TeamChangeImpact,
  changeImpactOf,
  memberOf,
  sameModelFamily,
} from '../../data-access/evaluation-team.models';
import { EvaluationTeamService } from '../../data-access/evaluation-team.service';
import { ModelChoice } from '../../data-access/function-models.models';

/** Local ONNX embeddings only run inside llm-service: they never grade. */
const LOCAL_EMBEDDINGS = 'onnx-local';

/** Id of the Evaluator function card, which is where the main evaluator is proposed and calibrated. */
const EVALUATOR_CARD_ID = 'function-EVALUATOR';

/** What an administrator has picked for one function and not saved yet. */
interface TeamDraft {
  readonly credentialId: string | null;
  readonly deploymentId: string | null;
}

/** Everything the template needs to draw one row. */
interface TeamRow {
  readonly fn: EvaluationTeamFunction;
  readonly assignable: boolean;
  readonly impact: TeamChangeImpact;
  readonly credentialOptions: GenericSelectOption[];
  readonly modelOptions: GenericSelectOption[];
  readonly credentialId: string;
  readonly deploymentId: string;
  readonly dirty: boolean;
  /** Name of the model in force (the draft's when it picked one), empty when there is none. */
  readonly modelName: string;
  readonly credentialName: string;
  /** Null while no model is chosen. */
  readonly limitsLoaded: boolean | null;
  readonly sameFamily: boolean;
  readonly credentialWithoutModels: boolean;
}

/**
 * "Equipo de evaluación y calibración": the main evaluator, the second evaluator, the arbiter and
 * the calibration copilot of the organization. Each row picks a credential and one of its models,
 * says whether the model has its limits loaded, and warns when the second evaluator is of the same
 * family as the main one. Changing the second evaluator or the arbiter asks teachers to recalibrate;
 * the main evaluator is proposed and calibrated from its own card.
 */
@Component({
  selector: 'app-evaluation-team-section',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericSelect,
    GenericSkeleton,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './evaluation-team-section.component.html',
  styleUrl: './evaluation-team-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvaluationTeamSectionComponent {
  /** The same discovered and registered models offered by the function cards. */
  readonly choices = input<readonly ModelChoice[]>([]);
  private readonly api = inject(EvaluationTeamService);
  private readonly providers = inject(LlmProvidersService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);

  readonly team = this.api.resource(() => true);
  private readonly cards = this.providers.cardsResource(() => GLOBAL_SCOPE);

  /** Whether the person may change the team (`llm.catalog.write`); else they only read it. */
  readonly canWrite = computed(() => this.permissions.can('manageAiModels'));
  /** The function being saved, if any. */
  readonly busy = signal<EvaluationTeamFunction | null>(null);
  readonly confirmOpen = signal(false);
  private readonly pending = signal<EvaluationTeamFunction | null>(null);

  readonly failed = computed(() => !!this.team.error() || !!this.cards.error());
  readonly loading = computed(
    () =>
      !this.failed() &&
      ((this.team.isLoading() && this.team.value() === undefined) ||
        (this.cards.isLoading() && this.cards.value().length === 0)),
  );

  /** Credentials with registered or discovered chat models. */
  private readonly chatCards = computed<readonly ProviderCard[]>(() =>
    valueOr(this.cards, []).filter(
      card =>
        card.providerKey !== LOCAL_EMBEDDINGS &&
        (card.models.some(model => model.kind === 'chat') ||
          (card.state === 'ACTIVE' && this.modelsFor(card.id).length > 0)),
    ),
  );

  /** What was picked and not saved; starts from the saved model and resets when it changes. */
  private readonly drafts = linkedSignal<Record<string, TeamDraft>>(() => {
    const team = valueOr(this.team, undefined);
    const drafts: Record<string, TeamDraft> = {};
    for (const fn of EVALUATION_TEAM_FUNCTIONS) {
      const member = memberOf(team, fn);
      drafts[fn] = {
        credentialId: member?.credentialId ?? null,
        deploymentId: member?.modelDeploymentId ?? null,
      };
    }
    return drafts;
  });

  readonly rows = computed<readonly TeamRow[]>(() => {
    this.i18n.lang();
    const team = valueOr(this.team, undefined);
    const drafts = this.drafts();
    const principalModel = memberOf(team, 'evaluator')?.modelId ?? null;
    return EVALUATION_TEAM_FUNCTIONS.map(fn => {
      const saved = memberOf(team, fn);
      const draft = drafts[fn];
      const card = this.chatCards().find(item => item.id === draft.credentialId);
      const choice = this.choiceOf(draft.credentialId, draft.deploymentId);
      const chosen = card?.models.find(model => model.id === draft.deploymentId);
      const keepsSaved = !!saved && draft.deploymentId === saved.modelDeploymentId;
      const modelName =
        chosen?.modelId ?? choice?.modelId ?? (keepsSaved ? (saved?.modelId ?? '') : '');
      const sameFamily = keepsSaved
        ? team?.warning?.code === SAME_FAMILY_WARNING && fn === 'evaluator_b'
        : fn === 'evaluator_b' && sameModelFamily(principalModel, modelName);
      return {
        fn,
        assignable: ASSIGNABLE_TEAM_FUNCTIONS.includes(fn),
        impact: changeImpactOf(fn),
        credentialOptions: this.credentialOptions(draft, saved?.credentialName ?? null),
        modelOptions: this.modelOptions(card, draft, saved),
        credentialId: draft.credentialId ?? '',
        deploymentId: draft.deploymentId ?? '',
        dirty: draft.deploymentId !== (saved?.modelDeploymentId ?? null),
        modelName,
        credentialName: card?.displayName ?? saved?.credentialName ?? '',
        limitsLoaded: chosen
          ? !!chosen.limitsCertified
          : keepsSaved
            ? !!saved?.limitsCertified
            : null,
        sameFamily,
        credentialWithoutModels:
          !!draft.credentialId && !!card && this.modelOptions(card, draft, saved).length === 0,
      };
    });
  });

  /** The name shown in the confirmation of the change that is waiting. */
  readonly pendingName = computed(() => {
    const fn = this.pending();
    return fn ? this.i18n.t(`admin.llm.team.members.${fn}.name`) : '';
  });

  private credentialOptions(draft: TeamDraft, savedName: string | null): GenericSelectOption[] {
    const options = this.chatCards().map(card => ({ value: card.id, label: card.displayName }));
    if (draft.credentialId && savedName && !options.some(o => o.value === draft.credentialId)) {
      options.unshift({ value: draft.credentialId, label: savedName });
    }
    return options;
  }

  private modelOptions(
    card: ProviderCard | undefined,
    draft: TeamDraft,
    saved: { modelDeploymentId: string | null; modelId: string | null } | undefined,
  ): GenericSelectOption[] {
    const options = card
      ? this.modelsFor(card.id).map(model => ({
          value:
            model.ref === draft.deploymentId
              ? model.ref
              : (model.deploymentId ??
                card.models.find(registered => registered.modelId === model.modelId)?.id ??
                model.ref),
          label: model.modelId,
        }))
      : [];
    for (const model of card?.models ?? []) {
      if (model.kind === 'chat' && !options.some(option => option.label === model.modelId)) {
        options.push({ value: model.id, label: model.modelId });
      }
    }
    if (
      saved?.modelDeploymentId &&
      saved.modelId &&
      draft.deploymentId === saved.modelDeploymentId &&
      !options.some(o => o.value === saved.modelDeploymentId)
    ) {
      options.unshift({ value: saved.modelDeploymentId, label: saved.modelId });
    }
    return options;
  }

  private modelsFor(credentialId: string): readonly ModelChoice[] {
    return this.choices().filter(
      choice => choice.credentialId === credentialId && choice.kind === 'chat',
    );
  }

  private choiceOf(credentialId: string | null, selected: string | null): ModelChoice | undefined {
    return this.choices().find(
      choice =>
        choice.credentialId === credentialId &&
        (choice.ref === selected || choice.deploymentIds.includes(selected ?? '')),
    );
  }

  /**
   * @param fn the row
   * @param credentialId the credential picked; its only model is chosen right away
   */
  pickCredential(fn: EvaluationTeamFunction, credentialId: string): void {
    const card = this.chatCards().find(item => item.id === credentialId);
    const models = card
      ? this.modelOptions(card, { credentialId, deploymentId: null }, undefined)
      : [];
    this.drafts.update(current => ({
      ...current,
      [fn]: { credentialId, deploymentId: models.length === 1 ? models[0].value : null },
    }));
  }

  /**
   * @param fn the row
   * @param deploymentId the model picked, one of the credential's
   */
  pickModel(fn: EvaluationTeamFunction, deploymentId: string): void {
    this.drafts.update(current => ({
      ...current,
      [fn]: { credentialId: current[fn].credentialId, deploymentId },
    }));
  }

  /**
   * Saves a row; the second evaluator and the arbiter first ask to confirm, because their change
   * sends teachers a notice to recalibrate.
   *
   * @param fn the row
   */
  requestSave(fn: EvaluationTeamFunction): void {
    if (this.busy() || !this.canWrite() || !this.drafts()[fn].deploymentId) {
      return;
    }
    if (changeImpactOf(fn) === 'recalibrate') {
      this.pending.set(fn);
      this.confirmOpen.set(true);
      return;
    }
    this.save(fn);
  }

  confirmChange(): void {
    const fn = this.pending();
    this.pending.set(null);
    if (fn) {
      this.save(fn);
    }
  }

  retry(): void {
    this.team.reload();
    this.cards.reload();
  }

  /** Brings the Evaluator card into view: the main evaluator is changed there. */
  goToEvaluatorCard(): void {
    this.document.getElementById(EVALUATOR_CARD_ID)?.scrollIntoView({ block: 'center' });
  }

  private save(fn: EvaluationTeamFunction): void {
    const deploymentId = this.drafts()[fn].deploymentId;
    if (!deploymentId || this.busy() || !this.canWrite()) {
      return;
    }
    const name = this.i18n.t(`admin.llm.team.members.${fn}.name`);
    this.busy.set(fn);
    const choice = this.choiceOf(this.drafts()[fn].credentialId, deploymentId);
    const registered =
      choice && !choice.deploymentId
        ? this.providers
            .registerModel(GLOBAL_SCOPE, choice.credentialId, choice.modelId, 'chat')
            .pipe(map(model => model.id))
        : of(choice?.ref === deploymentId ? (choice.deploymentId ?? deploymentId) : deploymentId);
    registered.pipe(switchMap(id => this.api.assign(fn, id, crypto.randomUUID()))).subscribe({
      next: () => {
        this.busy.set(null);
        this.team.reload();
        this.cards.reload();
        this.toast.success(this.i18n.t('admin.llm.team.saved', { name }));
      },
      error: (failure: unknown) => {
        this.busy.set(null);
        const problem = toProviderProblem(failure);
        this.toast.error(
          this.i18n.t('admin.llm.team.saveFailed', { name }),
          problem.error === 'model_limit'
            ? this.i18n.t('admin.llm.functions.limitBody')
            : problem.status === 429
              ? this.i18n.t('admin.llm.common.rateLimited')
              : this.i18n.t('admin.llm.common.unavailable'),
        );
        this.cards.reload();
      },
    });
  }
}
