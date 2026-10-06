import { HttpErrorResponse } from '@angular/common/http';

import { describe, expect, it } from 'vitest';

import { ERROR_TRANSLATIONS, parseBackendError } from './theory-bank.models';

/**
 * Validation keys the theoretical-challenge service returns for the four
 * question types the editor maintains (ItemRequestDto and the multiple choice,
 * true/false, matching and ordering payload validators, scoring included).
 */
const BACKEND_KEYS_OF_EDITABLE_TYPES = [
  'Statement must not be blank',
  'item.type.required',
  'item.payload.required',
  'item.criterion.required',
  'item.payload.inconsistent',
  'item.payload.multipleChoice.optionsMinSize',
  'item.payload.multipleChoice.optionsMustBeText',
  'item.payload.multipleChoice.optionsDuplicated',
  'item.criterion.multipleChoice.correctIndexRequired',
  'item.criterion.multipleChoice.correctIndexOutOfRange',
  'item.criterion.multipleChoice.scoringModeInvalid',
  'item.criterion.multipleChoice.weightsMustBeArray',
  'item.criterion.multipleChoice.weightsCountMismatch',
  'item.criterion.multipleChoice.weightsOutOfRange',
  'item.criterion.multipleChoice.positiveWeightsMustSum100',
  'item.criterion.multipleChoice.correctIndexesRequired',
  'item.criterion.multipleChoice.correctIndexesOutOfRange',
  'item.criterion.scoring.mustBeObject',
  'item.criterion.scoring.floorInvalid',
  'item.payload.trueFalse.mustBeObject',
  'item.criterion.trueFalse.correctValueRequired',
  'item.payload.matching.leftRequired',
  'item.payload.matching.rightRequired',
  'item.payload.matching.duplicateLeftElements',
  'item.payload.matching.duplicateRightElements',
  'item.payload.matching.elementsMustBeText',
  'item.criterion.matching.pairsRequired',
  'item.criterion.matching.duplicateLeft',
  'item.criterion.matching.unknownLeftElement',
  'item.criterion.matching.unknownRightElement',
  'item.criterion.matching.unpairedLeftElement',
  'item.payload.ordering.itemsMinSize',
  'item.payload.ordering.itemsMustBeText',
  'item.payload.ordering.itemsDuplicated',
  'item.criterion.ordering.orderRequired',
  'item.criterion.ordering.unknownElement',
  'item.criterion.ordering.duplicateElement',
  'item.criterion.ordering.missingElement',
  'item.payload.openAnswer.instructionsRequired',
  'item.criterion.openAnswer.mustBeObject',
  'item.criterion.openAnswer.rubricMustBeText',
  'item.type.deferred',
  'item.edit.optionIdReused',
  'item.edit.teacherReviewInImmediateContent',
  'item.payload.collidingKeys',
  'item.criterion.collidingKeys',
  'item.payload.optionIds.mustBeText',
  'item.payload.optionIds.sizeMismatch',
  'item.payload.optionIds.blank',
  'item.payload.optionIds.tooLong',
  'item.payload.optionIds.duplicated',
];

describe('ERROR_TRANSLATIONS', () => {
  it.each(BACKEND_KEYS_OF_EDITABLE_TYPES)('translates the backend key %s', key => {
    expect(ERROR_TRANSLATIONS[key]).toBeTruthy();
  });

  it('only holds keys the backend sends', () => {
    expect(Object.keys(ERROR_TRANSLATIONS).sort()).toEqual(
      [...BACKEND_KEYS_OF_EDITABLE_TYPES].sort(),
    );
  });
});

describe('parseBackendError', () => {
  const badRequest = (message: string): HttpErrorResponse =>
    new HttpErrorResponse({ status: 400, error: { status: 400, message } });

  it('maps a single field error to its i18n text', () => {
    expect(parseBackendError(badRequest('statement: Statement must not be blank'))).toEqual({
      fieldErrors: { statement: 'El enunciado no puede estar vacío' },
    });
  });

  it('maps every field of a multi-field message', () => {
    const parsed = parseBackendError(
      badRequest(
        'criterion.pairs: item.criterion.matching.unpairedLeftElement; ' +
          'payload.left: item.payload.matching.duplicateLeftElements; ' +
          'payload.right: item.payload.matching.duplicateRightElements',
      ),
    );

    expect(parsed).toEqual({
      fieldErrors: {
        'criterion.pairs': 'Todos los elementos izquierdos deben estar emparejados',
        'payload.left': 'Existen elementos duplicados en la columna izquierda',
        'payload.right': 'Existen elementos duplicados en la columna derecha',
      },
    });
  });

  it('keeps the raw text of an unknown i18n key', () => {
    expect(parseBackendError(badRequest('payload: item.payload.unknown')).fieldErrors).toEqual({
      payload: 'item.payload.unknown',
    });
  });

  it('maps the 422 of a deferred type to the type field (HU13)', () => {
    const deferred = new HttpErrorResponse({
      status: 422,
      error: { status: 422, message: 'type: item.type.deferred' },
    });

    expect(parseBackendError(deferred)).toEqual({
      fieldErrors: { type: 'Este tipo de pregunta está diferido y todavía no se puede usar' },
    });
  });

  it('turns a message without a field into a translated general error', () => {
    expect(parseBackendError(badRequest('item.type.required'))).toEqual({
      fieldErrors: {},
      generalError: 'El tipo de pregunta es obligatorio',
    });
  });

  it('does not take the text before a colon of a general message as a field', () => {
    const notFound = new HttpErrorResponse({
      status: 404,
      error: { status: 404, message: 'Item not found with id: 7' },
    });

    expect(parseBackendError(notFound)).toEqual({
      fieldErrors: {},
      generalError: 'Item not found with id: 7',
    });
  });

  it('keeps the general problems of a message that also has field errors', () => {
    expect(
      parseBackendError(
        badRequest('el cuerpo no es un JSON valido; statement: Statement must not be blank'),
      ),
    ).toEqual({
      fieldErrors: { statement: 'El enunciado no puede estar vacío' },
      generalError: 'el cuerpo no es un JSON valido',
    });
  });

  it('reads a plain string body as the message', () => {
    const error = new HttpErrorResponse({ status: 400, error: 'type: item.type.required' });

    expect(parseBackendError(error).fieldErrors).toEqual({
      type: 'El tipo de pregunta es obligatorio',
    });
  });

  it('falls back to a generic validation message when the body has no message', () => {
    expect(parseBackendError({ error: {} })).toEqual({
      fieldErrors: {},
      generalError: 'Error de validación en el servidor',
    });
  });

  it('falls back to an unexpected-error message for a non-object error', () => {
    expect(parseBackendError(undefined)).toEqual({
      fieldErrors: {},
      generalError: 'Ocurrió un error inesperado al procesar la solicitud',
    });
  });
});
