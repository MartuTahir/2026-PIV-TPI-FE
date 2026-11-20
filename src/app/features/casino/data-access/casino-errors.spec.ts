import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { casinoErrorText, isVersionConflict, roomFieldErrors } from './casino-errors';

/** Echoes the key and its params, so the test reads which text was picked. */
const i18n = {
  t: (key: string, params?: Record<string, unknown>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key,
} as unknown as I18nPort;

function problem(status: number, body: object): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('casino errors', () => {
  it('tells each business rule of the casino by its RFC 9457 type', () => {
    const text = (slug: string, status = 409): string =>
      casinoErrorText(i18n, problem(status, { type: `https://tpi/problems/${slug}`, status }));

    expect(text('casino-version-conflict')).toBe('casino.errors.versionConflict');
    expect(text('casino-bank-insufficient')).toBe('casino.errors.bankInsufficient');
    expect(text('casino-bank-not-configured')).toBe('casino.errors.bankNotConfigured');
    expect(text('casino-room-state-conflict')).toBe('casino.errors.stateConflict');
    expect(text('casino-room-not-found', 404)).toBe('casino.errors.roomNotFound');
    expect(text('casino-game-not-available', 422)).toBe('casino.errors.gameNotAvailable');
    expect(text('casino-disabled-for-course', 403)).toBe('casino.errors.disabledForCourse');
    expect(text('casino-room-closed', 409)).toBe('casino.play.errors.roomClosed');
    expect(text('casino-limit-reached', 422)).toBe('casino.play.errors.limitReached');
    expect(text('casino-saved-play-name-taken', 409)).toBe('casino.play.errors.savedPlayNameTaken');
    expect(text('casino-saved-play-not-found', 404)).toBe('casino.play.errors.savedPlayNotFound');
  });

  it('names the rejected field with the label of the screen, never the backend detail', () => {
    const error = problem(400, {
      type: 'validation-error',
      detail: 'La entrada máxima no puede ser menor que la mínima.',
      errors: [{ field: 'config.max_buy_in', message: 'x', code: 'VALIDATION_INVALID_VALUE' }],
    });

    expect(casinoErrorText(i18n, error)).toBe(
      'casino.errors.invalidField {"field":"casino.config.maxBuyIn"}',
    );
    expect(
      casinoErrorText(
        i18n,
        problem(400, { errors: [{ field: 'config.payout_by_type.RED', message: 'x' }] }),
      ),
    ).toBe('casino.errors.invalidField {"field":"casino.groups.betTypes"}');
  });

  it('falls back on what the status allows', () => {
    expect(casinoErrorText(i18n, problem(400, {}))).toBe('casino.errors.invalid');
    expect(casinoErrorText(i18n, problem(403, {}))).toBe('casino.errors.forbidden');
    expect(casinoErrorText(i18n, problem(500, {}))).toBe('casino.errors.generic');
  });

  it('spots the version conflict among the 409s', () => {
    expect(isVersionConflict(problem(409, { type: 'casino-version-conflict' }))).toBe(true);
    expect(isVersionConflict(problem(409, { type: 'casino-bank-insufficient' }))).toBe(false);
  });

  it('names the fields of the room form a validation error rejected, each once', () => {
    const error = problem(400, {
      type: 'validation-error',
      errors: [
        { field: 'config.min_bet', message: 'x' },
        { field: 'config.max_bet_by_type.STRAIGHT', message: 'x' },
        { field: 'config.payout_by_type', message: 'x' },
        { field: 'sessions_per_day', message: 'x' },
        { field: 'config.mode', message: 'x' },
      ],
    });

    expect(roomFieldErrors(error)).toEqual(['minBet', 'betTypes', 'sessionsPerDay']);
    expect(roomFieldErrors(problem(409, { type: 'casino-version-conflict' }))).toEqual([]);
  });
});
