import { computed, effect, inject, signal, untracked } from '@angular/core';

import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';
import { isInlineType } from '../practical-challenges/data-access/inline-attempt.models';
import { LanguageCatalogService } from '../practical-challenges/data-access/language-catalog.service';
import {
  ChallengeType as PracticalChallengeType,
  CREATABLE_WORKSPACE_TYPES,
  FORM_PRACTICAL_TYPES,
  ProgrammingLanguage,
  fixedLanguageOf,
} from '../practical-challenges/data-access/practical-challenges.models';
import {
  type ChallengeComposition,
  publishedChallengeTypes,
  toChallengeComposition,
} from '../practical-challenges/data-access/technology-selection.models';
import { TechnologySelectionStore } from '../practical-challenges/data-access/technology-selection.store';
import {
  CHALLENGE_SETTINGS_DEFAULTS,
  type ChallengeSettings,
  allowsSingleAttempt,
  withoutRetryOptions,
} from '../types/challenge-settings';
import type {
  ChallengeDifficulty,
  ChallengeType,
  CreateChallengeRequest,
} from '../types/challenge-response';
import { DESCRIPTION_HTML_MAX_LENGTH } from '../utils/challenge-html.util';
import { baseXpFor, settingsContext, xpRangeFor } from '../utils/challenge-authoring.util';
import { AuthoringParametersService } from './authoring-parameters.service';
import type { ChallengeFormField, RefusedValues } from './challenge-refusal';

/**
 * Settings a new challenge starts with. Rewards are not authorable: the engine resolves the XP
 * from the difficulty (PAR-01) and the coins from the platform amount (PAR-03), so both stay null.
 */
export const CREATE_SETTINGS: ChallengeSettings = {
  ...CHALLENGE_SETTINGS_DEFAULTS,
  coins: null,
  llmAllowed: false,
};

/** Workspace modalities (a repository the student works in): the ones that can use the AI evaluator. */
export const isWorkspaceType = (value: string): boolean =>
  (CREATABLE_WORKSPACE_TYPES as readonly string[]).includes(value);

const DIFFICULTIES: readonly ChallengeDifficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];

/** Language and frontend of a form where nothing has been picked yet. */
const DEFAULT_LANGUAGE: string = ProgrammingLanguage.Java;
const DEFAULT_FRONTEND_KIND = 'none';

/**
 * The definition and rules of a challenge as the authoring screens ask for them: the values, the
 * engine's validation and the request they become. Shared by the challenge creation page and the
 * course page that adds a challenge to a section, so both validate and send the same thing.
 * Call it in an injection context (a field initializer of a component) whose providers include a
 * `TechnologySelectionStore`: the practical language and frontend follow what it resolves.
 */
export function createChallengeDraftForm() {
  const i18n = inject(I18nPort);
  const authoringParameters = inject(AuthoringParametersService);
  const languageCatalog = inject(LanguageCatalogService);
  /** The technologies picked and the backend's answer; the language and frontend follow it. */
  const selection = inject(TechnologySelectionStore);

  const title = signal('');
  const description = signal('');
  const type = signal<ChallengeType>('PRACTICAL');
  const difficulty = signal<ChallengeDifficulty>('MEDIUM');
  const retries = signal('2');
  const approvalThreshold = signal('60');
  /** Configurable behavior of the new challenge (G09-HU37). */
  const settings = signal<ChallengeSettings>({ ...CREATE_SETTINGS });
  const practicalType = signal<string>(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  const programmingLanguage = signal<string>(DEFAULT_LANGUAGE);
  const frontendKind = signal<string>(DEFAULT_FRONTEND_KIND);
  const aiEvaluator = signal(false);
  const hasSubmitted = signal(false);
  /** Values the engine refused on the last submit; each field shows it until it changes. */
  const refused = signal<RefusedValues>({});
  /** Modality the resolved technologies offer instead of the current one, until the author confirms. */
  const pendingType = signal<string | null>(null);

  const languageOptions = computed<GenericSelectOption[]>(() =>
    languageCatalog.languages().map(language => ({ value: language.code, label: language.name })),
  );
  /**
   * Types the form has a flow for that the technology catalog publishes for the resolved language
   * (`challenge_types`); which language accepts which type is never decided here. SQL has no
   * project to build: besides the query it only offers the inline modalities (bug hunting and code
   * completion), where SQL is the language of the one file the student reads.
   */
  const creatableTypes = computed<readonly PracticalChallengeType[]>(() => {
    const language = programmingLanguage();
    const published = publishedChallengeTypes(selection.options(), language);
    const publishedForForm = FORM_PRACTICAL_TYPES.filter(value => published.has(value));
    return language === String(ProgrammingLanguage.Sql)
      ? publishedForForm.filter(
          value => value === PracticalChallengeType.SqlQuery || isInlineType(value),
        )
      : publishedForForm;
  });
  /** Whether the catalog publishes the type for the resolved language and the form has its flow. */
  const isCreatableType = (value: string): value is PracticalChallengeType =>
    (creatableTypes() as readonly string[]).includes(value);
  const practicalTypeOptions = computed<GenericSelectOption[]>(() => {
    i18n.lang();
    return creatableTypes().map(value => ({
      value,
      label: i18n.t('contentPage.type.' + value),
    }));
  });
  /** Name of a modality, as the selector shows it. */
  const typeLabel = (value: string): string => i18n.t('contentPage.type.' + value);
  /** What the chosen type asks of the professor beyond the general flow; empty when nothing. */
  const practicalTypeHint = computed(() => {
    i18n.lang();
    const chosen = practicalType();
    if (chosen === String(PracticalChallengeType.BugFixing)) {
      return i18n.t('challengeForm.practical.bugFixingHint');
    }
    if (chosen === String(PracticalChallengeType.Refactoring)) {
      return i18n.t('challengeForm.practical.refactoringHint');
    }
    return chosen === String(PracticalChallengeType.SqlQuery)
      ? i18n.t('challengeForm.practical.sqlHint')
      : '';
  });
  /** Whether the resolved technologies and the modality are a pair the service can prepare. */
  const practicalChoiceValid = computed(
    () =>
      selection.resolved() &&
      languageCatalog.languages().some(language => language.code === programmingLanguage()) &&
      isCreatableType(practicalType()),
  );
  /** The composition the backend resolved, sent back at creation; undefined while unresolved. */
  const composition = computed<ChallengeComposition | undefined>(() => {
    const answer = selection.result();
    if (!selection.resolved() || !answer) return undefined;
    return toChallengeComposition(answer, selection.chosenStackId());
  });
  /** The pick resolves to SQL: a query, unless an inline modality reads it as one file. */
  const sqlResolved = computed(
    () => selection.result()?.language === String(ProgrammingLanguage.Sql),
  );

  /** Catalog technologies an imported language and frontend kind name; the resolver judges them. */
  const technologiesFor = (language: string, kind: string | null | undefined): string[] => {
    const options = selection.options();
    const base = options.find(option => option.language === language);
    const frontend =
      kind && kind !== 'none' ? options.find(option => option.id === kind) : undefined;
    return [base, frontend].flatMap(option => (option ? [option.id] : []));
  };

  /** Applies the modality the resolved technologies offer, after the author agreed to it. */
  const confirmTypeReplacement = (): void => {
    const next = pendingType();
    if (!next) return;
    practicalType.set(next);
    pendingType.set(null);
  };

  /** Keeps the current modality: the author changes the pick instead. */
  const cancelTypeReplacement = (): void => pendingType.set(null);

  /** Score scale of the form: the threshold has to stay inside it. */
  const maximumThreshold = computed(() => settings().maxScore);

  const typeOptions = computed<GenericSelectOption[]>(() => {
    i18n.lang();
    return ['PRACTICAL', 'THEORETICAL'].map(value => ({
      value,
      label: i18n.t('teacherCatalog.types.' + value),
    }));
  });

  /** Difficulty options matching the backend enum (BASIC, MEDIUM, ADVANCED). */
  const difficultyOptions = computed<GenericSelectOption[]>(() => {
    i18n.lang();
    return DIFFICULTIES.map(value => ({
      value,
      label: i18n.t('teacherCatalog.difficulties.' + value),
    }));
  });

  /** The engine's refusal of a field, while it still holds the value that was sent. */
  const refusal = (field: ChallengeFormField, current: string): string =>
    refused()[field] === current ? i18n.t('challengeForm.refused.' + field) : '';

  const titleError = computed(() => {
    i18n.lang();
    if (!hasSubmitted()) return '';
    const value = title().trim();
    if (!value) return i18n.t('challengeCreate.ui.validation.titleRequired');
    if (value.length > 100) return i18n.t('challengeForm.validation.titleTooLong');
    return refusal('title', title());
  });

  const descriptionError = computed(() => {
    i18n.lang();
    if (description().trim().length > DESCRIPTION_HTML_MAX_LENGTH) {
      return i18n.t('challengeCreate.ui.validation.descriptionHtmlTooLong');
    }
    return refusal('description', description());
  });

  const typeError = computed(() => {
    i18n.lang();
    if (!hasSubmitted()) return '';
    const value = type();
    if (value !== 'PRACTICAL' && value !== 'THEORETICAL') {
      return i18n.t('challengeForm.validation.typeRequired');
    }
    return refusal('type', value);
  });

  const difficultyError = computed(() => {
    i18n.lang();
    if (!hasSubmitted()) return '';
    const value = difficulty();
    if (!DIFFICULTIES.includes(value)) {
      return i18n.t('challengeForm.validation.difficultyRequired');
    }
    return refusal('difficulty', value);
  });

  /** Retries: a non-negative integer; the engine caps them with PAR-13. */
  const retriesError = computed(() => {
    i18n.lang();
    const raw = retries().trim();
    if (raw === '') {
      return hasSubmitted() ? i18n.t('challengeForm.validation.retriesRequired') : '';
    }
    const value = Number(raw);
    if (isNaN(value) || !Number.isInteger(value) || value < 0) {
      return i18n.t('challengeForm.validation.retriesInvalid');
    }
    const ceiling = authoringParameters.maxRetries();
    if (ceiling !== null && value > ceiling) {
      return i18n.t('challengeForm.validation.retriesAboveMax', { max: ceiling });
    }
    return refusal('retries', retries());
  });

  /** Approval threshold: inside the score scale. */
  const approvalThresholdError = computed(() => {
    i18n.lang();
    const raw = approvalThreshold().trim();
    if (raw === '') {
      return hasSubmitted() ? i18n.t('challengeForm.validation.thresholdRequired') : '';
    }
    const maximum = maximumThreshold();
    const value = Number(raw);
    if (isNaN(value) || !Number.isInteger(value) || value < 0 || value > maximum) {
      return i18n.t('challengeForm.validation.thresholdInvalid', { maximum });
    }
    return refusal('approvalThreshold', approvalThreshold());
  });

  /** Whether the title, description, type and difficulty hold values the engine accepts. */
  const definitionValid = computed(() => {
    const value = title().trim();
    return (
      !!value &&
      value.length <= 100 &&
      description().trim().length <= DESCRIPTION_HTML_MAX_LENGTH &&
      (type() === 'PRACTICAL' || type() === 'THEORETICAL') &&
      DIFFICULTIES.includes(difficulty())
    );
  });

  /** Whether the retries and the approval threshold hold values the engine accepts. */
  const rulesValid = computed(() => {
    const r = Number(retries().trim());
    if (retries().trim() === '' || isNaN(r) || !Number.isInteger(r) || r < 0) return false;
    const ceiling = authoringParameters.maxRetries();
    if (ceiling !== null && r > ceiling) return false;
    const a = Number(approvalThreshold().trim());
    return (
      approvalThreshold().trim() !== '' &&
      !isNaN(a) &&
      Number.isInteger(a) &&
      a >= 0 &&
      a <= maximumThreshold()
    );
  });

  /** Whether the basic information holds values the engine accepts. */
  const basicFieldsValid = computed(() => definitionValid() && rulesValid());

  const parameters = computed(() => authoringParameters.parameters()?.xpByDifficulty);
  const context = computed(() =>
    settingsContext(
      retries(),
      approvalThreshold(),
      baseXpFor(parameters(), difficulty()),
      xpRangeFor(parameters(), difficulty()),
    ),
  );

  const evaluatorAvailable = computed(
    () =>
      type() === 'PRACTICAL' &&
      isWorkspaceType(practicalType()) &&
      settings().gradingMode !== 'MANUAL',
  );

  const evaluatorReason = computed(() => {
    if (type() !== 'PRACTICAL') return 'challengeCreate.rules.aiEvaluatorReason.theoretical';
    if (!isWorkspaceType(practicalType())) {
      return 'challengeCreate.rules.aiEvaluatorReason.inlinePractical';
    }
    if (settings().gradingMode === 'MANUAL')
      return 'challengeCreate.rules.aiEvaluatorReason.manual';
    return '';
  });

  /** Form values as the refusal compares them: what each field showed when it was sent. */
  const sentValues = (): Partial<Record<ChallengeFormField, string>> => ({
    title: title(),
    description: description(),
    type: type(),
    difficulty: difficulty(),
    retries: retries(),
    approvalThreshold: approvalThreshold(),
  });

  /** The chosen settings with the AI decision applied; with one attempt, no retry-only options. */
  const settingsToSend = (llmAllowed: boolean): ChallengeSettings => {
    const chosen: ChallengeSettings = {
      ...settings(),
      llmAllowed,
      // The ceiling only exists with the AI on.
      ...(llmAllowed ? {} : { assessmentAiCeiling: null }),
    };
    return allowsSingleAttempt(context()) ? withoutRetryOptions(chosen) : chosen;
  };

  /** What the engine receives to create the challenge. */
  const createRequest = (llmAllowed: boolean): CreateChallengeRequest => ({
    title: title().trim(),
    description: description().trim(),
    type: type(),
    difficulty: difficulty(),
    retries: Number(retries().trim()),
    approvalThreshold: Number(approvalThreshold().trim()),
    settings: settingsToSend(llmAllowed),
  });

  /**
   * Language and frontend that travel with the practical hand-off. Java without a frontend keeps
   * the legacy request shape; a Java frontend keeps the optional language position empty. Any other
   * language sends its own language, and the frontend it resolved when the deployment publishes one
   * for it (C# next to Angular), so the hand-off never drops a choice the author made.
   */
  const creationArguments = (
    modality: PracticalChallengeType,
  ): [language: string | undefined, frontendKind: string | undefined] => {
    const language = fixedLanguageOf(modality) ?? programmingLanguage();
    // Refactoring is a single-project challenge: it never carries a frontend.
    if (modality === PracticalChallengeType.Refactoring) return [language, undefined];
    const frontend = frontendKind();
    const selected = frontend === 'none' ? undefined : frontend;
    if (language !== String(ProgrammingLanguage.Java)) return [language, selected];
    return [undefined, selected];
  };

  // The resolved technologies are the source of the language and the frontend; the backend judges
  // them for the chosen modality, so a modality change asks again.
  effect(() => {
    const answer = selection.result();
    if (!selection.resolved() || !answer) return;
    untracked(() => {
      programmingLanguage.set(answer.language ?? '');
      frontendKind.set((answer.frontendKind ?? 'none').toLowerCase());
    });
  });
  // An empty pick resolves nothing, so the last answer would keep narrowing the modalities (SQL
  // offers only the query): the language and frontend go back to what they were before any pick.
  effect(() => {
    if (selection.selection().length > 0) return;
    untracked(() => {
      programmingLanguage.set(DEFAULT_LANGUAGE);
      frontendKind.set(DEFAULT_FRONTEND_KIND);
    });
  });
  effect(() => {
    const chosen = practicalType();
    untracked(() => selection.challengeType.set(chosen));
  });
  // Picking a technology the chosen modality does not accept (SQL under algorithms) moves the
  // modality to one it accepts, so the pick and the modality are never a circular restriction.
  effect(() => {
    const chosen = selection.challengeType();
    if (!chosen || !(FORM_PRACTICAL_TYPES as readonly string[]).includes(chosen)) return;
    untracked(() => {
      if (practicalType() !== chosen) practicalType.set(chosen);
    });
  });
  // A resolved language that does not offer the chosen modality (a query technology only offers
  // the query) never swaps it silently: the author confirms the replacement or changes the pick.
  effect(() => {
    const creatable = creatableTypes();
    const chosen = practicalType();
    const resolved = selection.resolved();
    untracked(() => {
      pendingType.set(
        resolved && !(creatable as readonly string[]).includes(chosen)
          ? (creatable[0] ?? null)
          : null,
      );
    });
  });
  // A challenge written in SQL is a query unless the modality is an inline one (bug hunting, code
  // completion), where SQL is the language of the file: the inline modality stays. A pick that is no
  // longer SQL never leaves the query modality behind (it would narrow every language offered).
  // Only an answer judges it: while a modality change is asked again, the pick has no language yet,
  // and reading that as "not SQL" would drop the query modality the author just chose.
  effect(() => {
    if (selection.state() !== 'answered') return;
    const isQuery = sqlResolved();
    const picked = selection.selection();
    const chosen = practicalType();
    const query = String(PracticalChallengeType.SqlQuery);
    untracked(() => {
      if (isQuery && chosen !== query && !isInlineType(chosen)) {
        practicalType.set(PracticalChallengeType.SqlQuery);
      } else if (!isQuery && picked.length > 0 && chosen === query) {
        practicalType.set(PracticalChallengeType.AlgorithmsWithAutomaticTests);
      }
    });
  });

  return {
    title,
    description,
    type,
    difficulty,
    retries,
    approvalThreshold,
    settings,
    practicalType,
    programmingLanguage,
    frontendKind,
    aiEvaluator,
    hasSubmitted,
    refused,
    languageCatalog,
    selection,
    pendingType,
    languageOptions,
    creatableTypes,
    isCreatableType,
    practicalTypeOptions,
    typeLabel,
    composition,
    technologiesFor,
    confirmTypeReplacement,
    cancelTypeReplacement,
    practicalTypeHint,
    practicalChoiceValid,
    maximumThreshold,
    typeOptions,
    difficultyOptions,
    titleError,
    descriptionError,
    typeError,
    difficultyError,
    retriesError,
    approvalThresholdError,
    definitionValid,
    rulesValid,
    basicFieldsValid,
    settingsContext: context,
    evaluatorAvailable,
    evaluatorReason,
    sentValues,
    settingsToSend,
    createRequest,
    creationArguments,
  };
}

/** The challenge draft of an authoring screen; see {@link createChallengeDraftForm}. */
export type ChallengeDraftForm = ReturnType<typeof createChallengeDraftForm>;
