import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../core/models/problem-details.model';

import { criterionKey, weightsSumHundredths } from './open-answer-criteria.rules';
import { RubricRef } from './open-answer-rubric.models';
import {
  LIBRARY_CRITERION_CODES,
  SavedCriterion,
  SavedRubric,
  SavedRubricCriterion,
  SavedRubricRequest,
} from './saved-library.models';
import { OpenAnswerGradingCriterion } from './theory-bank.models';

/** What loading a saved rubric puts in the question: a copy, plus where it came from. */
export interface LoadedRubric {
  readonly criteria: OpenAnswerGradingCriterion[];
  /** The general instruction of the rubric, or empty when it has none. */
  readonly gradingInstructions: string;
  readonly savedRubricRef: RubricRef;
}

/**
 * One criterion of a saved rubric as a criterion of the question. It keeps which saved criterion
 * and version it is, so saving the question as a rubric again reuses it instead of a duplicate.
 * @param criterion the criterion of the saved rubric
 * @returns the copy for the question
 */
const fromRubricCriterion = (criterion: SavedRubricCriterion): OpenAnswerGradingCriterion => ({
  key: criterion.key,
  name: criterion.name,
  description: criterion.description,
  weight: criterion.weight,
  savedCriterionRef: { id: criterion.savedCriterionId, version: criterion.savedCriterionVersion },
});

/**
 * Copies a saved rubric into the question (D24 T-R4): its criteria with their weights, and its
 * general instruction as `gradingInstructions`. The question does not depend on it afterwards.
 * @param rubric the saved rubric, in its current version
 * @returns what the question gets
 */
export const loadRubric = (rubric: SavedRubric): LoadedRubric => ({
  criteria: rubric.criteria.map(fromRubricCriterion),
  gradingInstructions: rubric.generalInstructions ?? '',
  savedRubricRef: { id: rubric.id, version: rubric.version },
});

/**
 * Copies a saved criterion into the question (D24 T-R4). The professor sets the weight; it starts
 * with what is left to reach 100. Its key changes only if the question already has it.
 * @param saved the saved criterion
 * @param current the criteria the question already has
 * @returns the new criterion of the question
 */
export const loadCriterion = (
  saved: SavedCriterion,
  current: readonly OpenAnswerGradingCriterion[],
): OpenAnswerGradingCriterion => {
  const left = 10000 - weightsSumHundredths(current);
  return {
    key: criterionKey(saved.key, new Set(current.map(each => each.key))),
    name: saved.name,
    description: saved.description,
    weight: left > 0 ? left / 100 : Number.NaN,
    savedCriterionRef: { id: saved.id, version: saved.version },
  };
};

/** The name and description the professor gives the rubric to save. */
export interface RubricDraft {
  readonly name: string;
  readonly description: string;
}

/**
 * The request that saves the criteria of the question as a rubric of the library. A criterion
 * that came from the library sends again its saved id and version (re-saving it otherwise would
 * duplicate it); empty optional texts are left out.
 * @param draft the name and description of the rubric
 * @param criteria the criteria of the question
 * @param generalInstructions the general instruction of the question
 * @returns the body of the POST or PUT
 */
export const rubricRequest = (
  draft: RubricDraft,
  criteria: readonly OpenAnswerGradingCriterion[],
  generalInstructions: string,
): SavedRubricRequest => {
  const description = draft.description.trim();
  const instructions = generalInstructions.trim();
  return {
    name: draft.name.trim(),
    ...(description ? { description } : {}),
    ...(instructions ? { generalInstructions: instructions } : {}),
    criteria: criteria.map(each => ({
      ...(each.savedCriterionRef
        ? {
            savedCriterionId: each.savedCriterionRef.id,
            savedCriterionVersion: each.savedCriterionRef.version,
          }
        : {}),
      key: each.key,
      name: each.name.trim(),
      description: each.description.trim(),
      weight: each.weight,
    })),
  };
};

/**
 * After saving the rubric, each criterion of the question points to the saved criterion and
 * version the rubric now uses (same order), so the next save sends them again.
 * @param criteria the criteria of the question
 * @param rubric the saved rubric the back answered with
 * @returns the criteria with their saved references
 */
export const withSavedRefs = (
  criteria: readonly OpenAnswerGradingCriterion[],
  rubric: SavedRubric,
): OpenAnswerGradingCriterion[] =>
  criteria.map((each, i) => {
    const saved = rubric.criteria[i];
    return saved
      ? {
          ...each,
          savedCriterionRef: { id: saved.savedCriterionId, version: saved.savedCriterionVersion },
        }
      : { ...each };
  });

/** A rubric save that failed on one criterion that came from the library. */
export interface LibraryCriterionProblem {
  /** The row, from 0. */
  readonly index: number;
  readonly code: (typeof LIBRARY_CRITERION_CODES)[keyof typeof LIBRARY_CRITERION_CODES];
  /** Only with `version_stale`: the version the saved criterion is at now. */
  readonly currentVersion?: number;
}

const LIBRARY_FIELD = /^criteria\[(\d+)\]\.saved_criterion_(id|version)$/;
const KNOWN_CODES: ReadonlySet<string> = new Set(Object.values(LIBRARY_CRITERION_CODES));

/** The `errors[]` of a failed request, from the error the interceptor or HttpClient gives. */
const problemErrors = (error: unknown): readonly unknown[] => {
  if (error instanceof ApiError) {
    return error.errors;
  }
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { errors?: unknown } | null;
    return Array.isArray(body?.errors) ? body.errors : [];
  }
  return [];
};

/**
 * The criteria a rubric save failed on because of the library (409 `version_stale`, 422
 * `not_found` / `version_not_found`, 400 `version_required`), with their row.
 * @param error the error of the save
 * @returns one problem per criterion, in the order the back sent them
 */
export const libraryCriterionProblems = (error: unknown): LibraryCriterionProblem[] =>
  problemErrors(error).flatMap(entry => {
    const { field, code, params } = (entry ?? {}) as {
      field?: unknown;
      code?: unknown;
      params?: Record<string, unknown>;
    };
    const match = typeof field === 'string' ? LIBRARY_FIELD.exec(field.trim()) : null;
    const rule = typeof params?.['rule'] === 'string' ? params['rule'] : code;
    if (!match || typeof rule !== 'string' || !KNOWN_CODES.has(rule)) {
      return [];
    }
    const current = params?.['currentVersion'];
    return [
      {
        index: Number(match[1]),
        code: rule as LibraryCriterionProblem['code'],
        ...(typeof current === 'number' ? { currentVersion: current } : {}),
      },
    ];
  });

/**
 * Drops the library reference of some criteria, so the next save stores them as new loose
 * criteria: what the professor chooses when theirs is gone from the library.
 * @param criteria the criteria of the question
 * @param indexes the rows to unlink
 * @returns the criteria, those rows without `savedCriterionRef`
 */
export const unlinkCriteria = (
  criteria: readonly OpenAnswerGradingCriterion[],
  indexes: ReadonlySet<number>,
): OpenAnswerGradingCriterion[] =>
  criteria.map((each, i) => {
    if (!indexes.has(i)) {
      return { ...each };
    }
    const { savedCriterionRef: _dropped, ...rest } = each;
    return rest;
  });

/**
 * Puts the current version of a saved criterion in a row, keeping its weight: what "reload"
 * does after another professor edited it (409 `version_stale`).
 * @param criteria the criteria of the question
 * @param index the row
 * @param saved the saved criterion in its current version
 * @returns the criteria with that row refreshed
 */
export const refreshCriterion = (
  criteria: readonly OpenAnswerGradingCriterion[],
  index: number,
  saved: SavedCriterion,
): OpenAnswerGradingCriterion[] =>
  criteria.map((each, i) =>
    i === index
      ? {
          ...each,
          name: saved.name,
          description: saved.description,
          savedCriterionRef: { id: saved.id, version: saved.version },
        }
      : { ...each },
  );
