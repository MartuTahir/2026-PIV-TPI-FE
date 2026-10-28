import { computed, effect, inject, signal, untracked } from '@angular/core';

import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';
import { LanguageCatalogService } from '../practical-challenges/data-access/language-catalog.service';
import {
  ChallengeType as PracticalChallengeType,
  CREATABLE_WORKSPACE_TYPES,
  ProgrammingLanguage,
  creatablePracticalTypes,
  fixedLanguageOf,
  isCreatablePracticalType,
} from '../practical-challenges/data-access/practical-challenges.models';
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

/** Settings a new challenge starts with: the engine standard, but 50 coins for passing it. */
export const CREATE_SETTINGS: ChallengeSettings = {
  ...CHALLENGE_SETTINGS_DEFAULTS,
  coins: 50,
  llmAllowed: false,
};

/** Workspace modalities (a repository the student works in): the ones that can use the AI evaluator. */
export const isWorkspaceType = (value: string): boolean =>
  (CREATABLE_WORKSPACE_TYPES as readonly string[]).includes(value);

const DIFFICULTIES: readonly ChallengeDifficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];

/**
 * The definition and rules of a challenge as the authoring screens ask for them: the values, the
 * engine's validation and the request they become. Shared by the challenge creation page and the
 * course page that adds a challenge to a section, so both validate and send the same thing.
 * Call it in an injection context (a field initializer of a component).
 */
export function createChallengeDraftForm() {
  const i18n = inject(I18nPort);
  const authoringParameters = inject(AuthoringParametersService);
  const languageCatalog = inject(LanguageCatalogService);

  const title = signal('');
  const description = signal('');
  /**
   * How the title and description are written. A new challenge starts in manual mode; an existing
   * one opens rich so its stored format is kept.
   */
  const descriptionMode = signal<'rich' | 'manual'>('manual');
  const type = signal<ChallengeType>('PRACTICAL');
  const difficulty = signal<ChallengeDifficulty>('MEDIUM');
  const retries = signal('2');
  const approvalThreshold = signal('60');
  /** Configurable behavior of the new challenge (G09-HU37). */
  const settings = signal<ChallengeSettings>({ ...CREATE_SETTINGS });
  const practicalType = signal<string>(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  const programmingLanguage = signal<string>(ProgrammingLanguage.Java);
  const frontendKind = signal<string>('none');
  const aiEvaluator = signal(false);
  const hasSubmitted = signal(false);
  /** Values the engine refused on the last submit; each field shows it until it changes. */
  const refused = signal<RefusedValues>({});

  const languageOptions = computed<GenericSelectOption[]>(() =>
    languageCatalog.languages().map(language => ({ value: language.code, label: language.name })),
  );
  /**
   * Types offered for the chosen language: bug fixing, refactoring and the inline ones (bug
   * hunting, code completion) need Java.
   */
  const practicalTypeOptions = computed<GenericSelectOption[]>(() => {
    i18n.lang();
    return creatablePracticalTypes(programmingLanguage()).map(value => ({
      value,
      label: i18n.t('contentPage.type.' + value),
    }));
  });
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
  /** Whether the language and modality are a pair the practical service can prepare. */
  const practicalChoiceValid = computed(
    () =>
      languageCatalog.languages().some(language => language.code === programmingLanguage()) &&
      isCreatablePracticalType(practicalType(), programmingLanguage()),
  );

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
    const chosen: ChallengeSettings = { ...settings(), llmAllowed };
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
   * the legacy request shape; a Java frontend keeps the optional language position empty.
   */
  const creationArguments = (
    modality: PracticalChallengeType,
  ): [] | [string] | [undefined, string] => {
    const language = fixedLanguageOf(modality) ?? programmingLanguage();
    if (language !== String(ProgrammingLanguage.Java)) return [language];
    const frontend = frontendKind();
    return frontend === 'none' ? [] : [undefined, frontend];
  };

  // A language that does not offer the chosen type (an inline one outside Java, anything but a
  // query for SQL) falls back to the first type it offers, so the form never prepares a pair its
  // selector does not show.
  effect(() => {
    const language = programmingLanguage();
    untracked(() => {
      if (!isCreatablePracticalType(practicalType(), language)) {
        const offered = creatablePracticalTypes(language);
        practicalType.set(offered[0] ?? PracticalChallengeType.AlgorithmsWithAutomaticTests);
      }
    });
  });

  return {
    title,
    description,
    descriptionMode,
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
    languageOptions,
    practicalTypeOptions,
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
