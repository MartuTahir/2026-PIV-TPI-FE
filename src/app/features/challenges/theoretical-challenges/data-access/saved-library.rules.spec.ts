import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  libraryCriterionProblems,
  loadCriterion,
  loadRubric,
  refreshCriterion,
  rubricRequest,
  unlinkCriteria,
  withSavedRefs,
} from './saved-library.rules';
import { SavedCriterion, SavedRubric } from './saved-library.models';
import { OpenAnswerGradingCriterion } from './theory-bank.models';

const RUBRIC: SavedRubric = {
  id: 'r-1',
  version: 3,
  name: 'Pilas',
  description: 'Para preguntas de pilas',
  generalInstructions: 'No penalizar la ortografía',
  criteria: [
    {
      savedCriterionId: 'sc-1',
      savedCriterionVersion: 2,
      key: 'concepto',
      name: 'Concepto',
      description: 'Explica qué es',
      weight: 60,
    },
    {
      savedCriterionId: 'sc-2',
      savedCriterionVersion: 1,
      key: 'ejemplo',
      name: 'Ejemplo',
      description: 'Da uno propio',
      weight: 40,
    },
  ],
  updatedAt: '2026-11-01T10:00:00Z',
};

const SAVED: SavedCriterion = {
  id: 'sc-9',
  version: 4,
  key: 'claridad',
  name: 'Claridad',
  description: 'Se entiende sin releer',
  updatedAt: '2026-11-01T10:00:00Z',
};

const row = (key: string, weight: number): OpenAnswerGradingCriterion => ({
  key,
  name: key,
  description: `About ${key}`,
  weight,
});

const conflict = (status: number, errors: unknown[]): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: { status, errors } });

describe('saved library rules (D24 T-R4)', () => {
  describe('loadRubric', () => {
    it('copies the criteria with their weights and the general instruction, and says where from', () => {
      expect(loadRubric(RUBRIC)).toEqual({
        criteria: [
          {
            key: 'concepto',
            name: 'Concepto',
            description: 'Explica qué es',
            weight: 60,
            savedCriterionRef: { id: 'sc-1', version: 2 },
          },
          {
            key: 'ejemplo',
            name: 'Ejemplo',
            description: 'Da uno propio',
            weight: 40,
            savedCriterionRef: { id: 'sc-2', version: 1 },
          },
        ],
        gradingInstructions: 'No penalizar la ortografía',
        savedRubricRef: { id: 'r-1', version: 3 },
      });
    });

    it('leaves the instruction empty for a rubric without one', () => {
      expect(loadRubric({ ...RUBRIC, generalInstructions: null }).gradingInstructions).toBe('');
    });
  });

  describe('loadCriterion', () => {
    it('copies key, name and description, and starts with what is left of the weight', () => {
      expect(loadCriterion(SAVED, [row('concepto', 60)])).toEqual({
        key: 'claridad',
        name: 'Claridad',
        description: 'Se entiende sin releer',
        weight: 40,
        savedCriterionRef: { id: 'sc-9', version: 4 },
      });
    });

    it('changes the key only when the question already has it', () => {
      expect(loadCriterion(SAVED, [row('claridad', 50)]).key).toBe('claridad_2');
    });

    it('leaves the weight for the professor when the others already add up to 100', () => {
      expect(loadCriterion(SAVED, [row('a', 50), row('b', 50)]).weight).toBeNaN();
    });
  });

  describe('rubricRequest', () => {
    it('sends again the saved id and version of the criteria that came from the library', () => {
      const criteria = loadRubric(RUBRIC).criteria;
      const request = rubricRequest(
        { name: '  Pilas ', description: '' },
        [...criteria, row('nuevo', 0)],
        '  ',
      );

      expect(request).toEqual({
        name: 'Pilas',
        criteria: [
          {
            savedCriterionId: 'sc-1',
            savedCriterionVersion: 2,
            key: 'concepto',
            name: 'Concepto',
            description: 'Explica qué es',
            weight: 60,
          },
          {
            savedCriterionId: 'sc-2',
            savedCriterionVersion: 1,
            key: 'ejemplo',
            name: 'Ejemplo',
            description: 'Da uno propio',
            weight: 40,
          },
          { key: 'nuevo', name: 'nuevo', description: 'About nuevo', weight: 0 },
        ],
      });
    });

    it('carries the description and the general instruction, trimmed, when there are', () => {
      const request = rubricRequest({ name: 'R', description: ' Para pilas ' }, [], ' Sé claro ');

      expect(request).toMatchObject({ description: 'Para pilas', generalInstructions: 'Sé claro' });
    });
  });

  it('points each criterion to what the saved rubric uses, in order', () => {
    const saved = withSavedRefs([row('concepto', 60), row('ejemplo', 40)], RUBRIC);

    expect(saved.map(each => each.savedCriterionRef)).toEqual([
      { id: 'sc-1', version: 2 },
      { id: 'sc-2', version: 1 },
    ]);
  });

  describe('libraryCriterionProblems', () => {
    it('reads the 409 of a criterion another professor edited, with its current version', () => {
      const error = conflict(409, [
        {
          field: 'criteria[1].saved_criterion_version',
          code: 'VALIDATION_RULE',
          params: { rule: 'library.criterion.version_stale', currentVersion: 5 },
        },
      ]);

      expect(libraryCriterionProblems(error)).toEqual([
        { index: 1, code: 'library.criterion.version_stale', currentVersion: 5 },
      ]);
    });

    it('reads the 422 of a criterion gone from the library, and ignores other problems', () => {
      const error = conflict(422, [
        {
          field: 'criteria[0].saved_criterion_id',
          params: { rule: 'library.criterion.not_found' },
        },
        { field: 'name', params: { rule: 'library.rubric.name_required' } },
        { field: 'criteria[2].weight', params: { rule: 'x' } },
      ]);

      expect(libraryCriterionProblems(error)).toEqual([
        { index: 0, code: 'library.criterion.not_found' },
      ]);
    });

    it('returns nothing for an error that is not a library one', () => {
      expect(libraryCriterionProblems(new Error('boom'))).toEqual([]);
      expect(libraryCriterionProblems(conflict(500, []))).toEqual([]);
    });
  });

  it('unlinks the chosen rows so they are saved as new criteria', () => {
    const criteria = loadRubric(RUBRIC).criteria;
    const unlinked = unlinkCriteria(criteria, new Set([0]));

    expect(unlinked[0]).not.toHaveProperty('savedCriterionRef');
    expect(unlinked[1].savedCriterionRef).toEqual({ id: 'sc-2', version: 1 });
  });

  it('brings the current version of one criterion, keeping its key and weight', () => {
    const criteria = loadRubric(RUBRIC).criteria;
    const current = { ...SAVED, id: 'sc-1', version: 5, name: 'Concepto nuevo' };

    expect(refreshCriterion(criteria, 0, current)[0]).toEqual({
      key: 'concepto',
      name: 'Concepto nuevo',
      description: 'Se entiende sin releer',
      weight: 60,
      savedCriterionRef: { id: 'sc-1', version: 5 },
    });
  });
});
