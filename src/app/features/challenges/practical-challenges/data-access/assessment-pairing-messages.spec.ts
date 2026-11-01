import { describe, expect, it } from 'vitest';

import { spanishI18n } from '../../../../core/i18n/i18n-testing';

import { describePairingFailure, describeSessionStatus } from './assessment-pairing-messages';
import { AssessmentPairingError } from './assessment-pairing.service';

const i18n = spanishI18n();

it.each([
  ['unsupported-language', 'equipo docente'],
  ['workspace-not-configured', 'administración del curso'],
])('maps the backend %s problem slug', (slug, contact) => {
  const view = describePairingFailure(i18n, failure(slug, 503));
  expect(view.canRequestCode).toBe(false);
  expect(view.message).toContain(contact);
});

const failure = (slug: string, status: number, retryAfter?: string): AssessmentPairingError =>
  new AssessmentPairingError(status, 'backend text', {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: undefined,
    detail: 'backend text',
    retryAfter,
  });

describe('describePairingFailure', () => {
  it.each([
    ['access-denied', 403],
    ['attempt-not-active', 409],
    ['environment-not-eligible', 409],
  ])('does not offer another code for %s', (slug, status) => {
    const view = describePairingFailure(i18n, failure(slug, status));
    expect(view.canRequestCode).toBe(false);
    expect(view.message).not.toContain('backend text');
  });

  it('SWF-004: explains that an ineligible project must be regenerated', () => {
    expect(
      describePairingFailure(i18n, failure('environment-not-eligible', 409)).message,
    ).toContain('regenerarlo');
  });

  it('tells how long to wait on a rate limit', () => {
    expect(describePairingFailure(i18n, failure('rate-limited', 429, '120'))).toEqual({
      message: 'Pediste demasiados códigos seguidos. Esperá 2 minutos y pedí otro.',
      canRequestCode: true,
      retryAfterSeconds: 120,
    });
    expect(describePairingFailure(i18n, failure('rate-limited', 429, '1')).message).toContain(
      '1 segundo',
    );
    expect(
      describePairingFailure(i18n, failure('rate-limited', 429)).retryAfterSeconds,
    ).toBeUndefined();
  });

  it.each(['assessment-disabled', 'assessment-not-configured', 'pairing-code-conflict'])(
    'lets the student try again on %s',
    slug => {
      expect(describePairingFailure(i18n, failure(slug, 503)).canRequestCode).toBe(true);
    },
  );

  it('falls back to a generic text for anything else', () => {
    expect(describePairingFailure(i18n, new Error('network')).canRequestCode).toBe(true);
    expect(describePairingFailure(i18n, failure('unknown-type', 500)).message).toContain(
      'conexión',
    );
  });
});

describe('describeSessionStatus (SWF-005)', () => {
  it('shows a linked and connected app', () => {
    expect(describeSessionStatus(i18n, { session: 'ACTIVE', connection: 'ONLINE' })).toEqual({
      label: 'App conectada',
      tone: 'success',
      closed: false,
    });
  });

  it('shows offline without alarm and says the deadline keeps running', () => {
    const view = describeSessionStatus(i18n, { session: 'ACTIVE', connection: 'OFFLINE' });
    expect(view.tone).toBe('gold');
    expect(view.label).toContain('el plazo corre');
  });

  it.each([null, undefined])(
    'never shows an active session as connected when the connection is %s',
    connection => {
      const view = describeSessionStatus(i18n, { session: 'ACTIVE', connection });
      expect(view.tone).toBe('neutral');
      expect(view.label).not.toContain('conectada');
      expect(view.label).toBe('App vinculada');
    },
  );

  it('marks a closed attempt, by submit or by deadline', () => {
    expect(
      describeSessionStatus(i18n, { session: 'ENDED', closedAt: 'x', closeReason: 'SUBMIT' }),
    ).toMatchObject({ closed: true, label: 'Intento entregado' });
    expect(
      describeSessionStatus(i18n, { session: 'ENDED', closedAt: 'x', closeReason: 'EXPIRED' })
        .label,
    ).toContain('venció el plazo');
  });

  it('an open attempt answered with null fields, as the backend sends them, is not closed', () => {
    expect(
      describeSessionStatus(i18n, {
        session: 'NONE',
        connection: null,
        lastSignalAt: null,
        deadline: '2026-10-08T04:36:57Z',
        closedAt: null,
        closeReason: null,
        acceptingPendingActivityUntil: null,
      }),
    ).toEqual({
      label: 'App sin vincular',
      tone: 'gold',
      closed: false,
    });
  });

  it.each(['NONE', 'REVOKED', 'ENDED', 'EXPIRED'] as const)(
    'invites to pair again for a %s session',
    session => {
      expect(describeSessionStatus(i18n, { session }).closed).toBe(false);
    },
  );
  it.each([
    ['PRACTICAL_LANGUAGE_UNSUPPORTED', 'equipo docente'],
    ['PRACTICAL_WORKSPACE_NOT_CONFIGURED', 'administración del curso'],
  ])('maps %s to translated recovery copy', (code, contact) => {
    const error = new AssessmentPairingError(503, 'raw backend message', {
      code,
      type: undefined,
      title: undefined,
      detail: undefined,
      retryAfter: undefined,
    });
    const view = describePairingFailure(i18n, error);
    expect(view.canRequestCode).toBe(false);
    expect(view.message).toContain(contact);
    expect(view.message).not.toContain('raw backend');
  });
});
