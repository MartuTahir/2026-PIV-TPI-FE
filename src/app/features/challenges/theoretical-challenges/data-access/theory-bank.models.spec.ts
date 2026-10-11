import { HttpErrorResponse } from '@angular/common/http';

import { describe, expect, it } from 'vitest';

import { ERROR_TRANSLATIONS, parseBackendError } from './theory-bank.models';

/**
 * Validation keys the theoretical-challenge service returns for the four
 * question types the editor maintains (ItemRequestDto and the multiple choice,
 * true/false, matching and ordering payload validators, scoring included).
 */
const BACKEND_KEYS_OF_EDITABLE_TYPES = [
  'item.statement.required',
  'item.type.required',
  'item.payload.required',
  'item.criterion.required',
  'item.payload.inconsistent',
  'item.payload.multiple_choice.options_min_size',
  'item.payload.multiple_choice.options_must_be_text',
  'item.payload.multiple_choice.options_duplicated',
  'item.criterion.multiple_choice.correct_index_required',
  'item.criterion.multiple_choice.correct_index_out_of_range',
  'item.criterion.multiple_choice.scoring_mode_invalid',
  'item.criterion.multiple_choice.weights_must_be_array',
  'item.criterion.multiple_choice.weights_count_mismatch',
  'item.criterion.multiple_choice.weights_out_of_range',
  'item.criterion.multiple_choice.positive_weights_must_sum_100',
  'item.criterion.multiple_choice.correct_indexes_required',
  'item.criterion.multiple_choice.correct_indexes_out_of_range',
  'item.criterion.scoring.must_be_object',
  'item.criterion.scoring.floor_invalid',
  'item.payload.true_false.must_be_object',
  'item.criterion.true_false.correct_value_required',
  'item.payload.matching.left_required',
  'item.payload.matching.right_required',
  'item.payload.matching.duplicate_left_elements',
  'item.payload.matching.duplicate_right_elements',
  'item.payload.matching.elements_must_be_text',
  'item.criterion.matching.pairs_required',
  'item.criterion.matching.duplicate_left',
  'item.criterion.matching.unknown_left_element',
  'item.criterion.matching.unknown_right_element',
  'item.criterion.matching.unpaired_left_element',
  'item.payload.ordering.items_min_size',
  'item.payload.ordering.items_must_be_text',
  'item.payload.ordering.items_duplicated',
  'item.criterion.ordering.order_required',
  'item.criterion.ordering.unknown_element',
  'item.criterion.ordering.duplicate_element',
  'item.criterion.ordering.missing_element',
  'item.payload.open_answer.instructions_required',
  'item.criterion.open_answer.must_be_object',
  'item.criterion.open_answer.rubric_must_be_text',
  'item.payload.short_answer.must_be_object',
  'item.criterion.short_answer.answers_min_size',
  'item.criterion.short_answer.answers_must_be_text',
  'item.criterion.short_answer.answers_must_not_be_blank',
  'item.payload.numeric.must_be_object',
  'item.criterion.numeric.expected_value_required',
  'item.criterion.numeric.tolerance_required',
  'item.criterion.numeric.tolerance_negative',
  'item.payload.missing_word.interaction_invalid',
  'item.payload.missing_word.text_required',
  'item.payload.missing_word.gaps_min_size',
  'item.payload.missing_word.gaps_marker_mismatch',
  'item.payload.missing_word.options_min_size',
  'item.criterion.missing_word.gaps_count_mismatch',
  'item.criterion.missing_word.correct_index_out_of_range',
  'item.type.deferred',
  'item.payload.drag_and_drop_image.image_url_required',
  'item.payload.drag_and_drop_image.image_url_invalid',
  'item.edit.option_id_reused',
  'item.edit.teacher_review_in_immediate_content',
  'item.payload.colliding_keys',
  'item.criterion.colliding_keys',
  'item.payload.option_ids.must_be_text',
  'item.payload.option_ids.size_mismatch',
  'item.payload.option_ids.blank',
  'item.payload.option_ids.too_long',
  'item.payload.option_ids.duplicated',
  // HU52: the 409s of editing a question of a wizard quiz.
  'content.wizard.multiple_choice_only',
  'content.wizard.min_options',
  'content.wizard.single_correct',
  'content.wizard.penalty_not_allowed',
  'content.wizard.attempts_in_progress',
];

describe('ERROR_TRANSLATIONS', () => {
  it('uses snake_case for every item error code segment', () => {
    for (const key of Object.keys(ERROR_TRANSLATIONS).filter(key => key.startsWith('item.'))) {
      expect(key).toMatch(/^item(\.[a-z0-9_]+)+$/);
    }
  });

  it('uses snake_case for every wizard quiz error code segment (HU52)', () => {
    for (const key of Object.keys(ERROR_TRANSLATIONS).filter(key => key.startsWith('content.'))) {
      expect(key).toMatch(/^content\.wizard(\.[a-z0-9_]+)+$/);
    }
  });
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
    expect(parseBackendError(badRequest('statement: item.statement.required'))).toEqual({
      fieldErrors: { statement: 'El enunciado no puede estar vacío' },
    });
  });

  it('maps every field of a multi-field message', () => {
    const parsed = parseBackendError(
      badRequest(
        'criterion.pairs: item.criterion.matching.unpaired_left_element; ' +
          'payload.left: item.payload.matching.duplicate_left_elements; ' +
          'payload.right: item.payload.matching.duplicate_right_elements',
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
        badRequest('el cuerpo no es un JSON valido; statement: item.statement.required'),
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
