import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../core/models/problem-details.model';
import {
  coinGrantRecipients,
  draftFingerprint,
  keepsGrantId,
  parseCoinAmount,
  skipReasonKey,
  toCoinGrantFailure,
  type CoinAdjustmentDraft,
} from './coin-adjustment';

const apiError = (status: number, code?: string, fields: string[] = []): ApiError =>
  new ApiError(
    {
      type: 'about:blank',
      title: 'x',
      status,
      detail: '',
      instance: '',
      requestId: '',
      code,
      errors: fields.map(field => ({ field, code: 'VALIDATION_INVALID', params: {} })),
    },
    null,
  );

const draft = (overrides: Partial<CoinAdjustmentDraft> = {}): CoinAdjustmentDraft => ({
  mode: 'credit',
  recipients: { target: 'SELECTED', studentIds: ['b', 'a'] },
  count: 2,
  amount: 50.5,
  reason: 'Participación clase 12',
  ...overrides,
});

describe('parseCoinAmount', () => {
  it('takes a comma or a point as decimal separator', () => {
    expect(parseCoinAmount('50,50')).toEqual({ value: 50.5 });
    expect(parseCoinAmount('50.5')).toEqual({ value: 50.5 });
    expect(parseCoinAmount(' 12 ')).toEqual({ value: 12 });
  });

  it('says why an amount cannot be sent', () => {
    expect(parseCoinAmount('')).toEqual({ problem: 'required' });
    expect(parseCoinAmount('1.000,50')).toEqual({ problem: 'format' });
    expect(parseCoinAmount('abc')).toEqual({ problem: 'format' });
    expect(parseCoinAmount('1,234')).toEqual({ problem: 'decimals' });
    expect(parseCoinAmount('0')).toEqual({ problem: 'positive' });
    expect(parseCoinAmount('-5')).toEqual({ problem: 'positive' });
    expect(parseCoinAmount('10000000000')).toEqual({ problem: 'tooLarge' });
  });

  it('takes the largest amount Accounting accepts', () => {
    expect(parseCoinAmount('9999999999,99')).toEqual({ value: 9_999_999_999.99 });
  });
});

describe('coinGrantRecipients', () => {
  it('sends no ids when every active student was picked without a search', () => {
    expect(coinGrantRecipients(['a', 'b'], true)).toEqual({ target: 'ALL_ACTIVE' });
  });

  it('sends one student as SINGLE and several as SELECTED, without repeats', () => {
    expect(coinGrantRecipients(['a'], false)).toEqual({ target: 'SINGLE', studentIds: ['a'] });
    expect(coinGrantRecipients(['a', 'b', 'a'], false)).toEqual({
      target: 'SELECTED',
      studentIds: ['a', 'b'],
    });
  });
});

describe('draftFingerprint', () => {
  it('is the same for the same students in another order', () => {
    const reordered = draft({ recipients: { target: 'SELECTED', studentIds: ['a', 'b'] } });
    expect(draftFingerprint('c1', draft())).toBe(draftFingerprint('c1', reordered));
  });

  it('changes with the amount, the reason or the course', () => {
    const base = draftFingerprint('c1', draft());
    expect(draftFingerprint('c1', draft({ amount: 51 }))).not.toBe(base);
    expect(draftFingerprint('c1', draft({ reason: 'Otra' }))).not.toBe(base);
    expect(draftFingerprint('c2', draft())).not.toBe(base);
  });
});

describe('toCoinGrantFailure', () => {
  it('reads the business codes', () => {
    expect(toCoinGrantFailure(apiError(409, 'ACCOUNTING_COIN_GRANT_COHORT_ARCHIVED'))).toEqual({
      kind: 'archived',
    });
    expect(toCoinGrantFailure(apiError(422, 'ACCOUNTING_COIN_GRANT_BALANCE_OVERFLOW'))).toEqual({
      kind: 'overflow',
    });
    expect(toCoinGrantFailure(apiError(422, 'ACCOUNTING_COIN_GRANT_NO_ELIGIBLE_STUDENTS'))).toEqual(
      { kind: 'noEligible' },
    );
  });

  it('points a validation error at the fields of the panel', () => {
    expect(
      toCoinGrantFailure(apiError(400, 'VALIDATION_ERROR', ['amount', 'student_ids', 'target'])),
    ).toEqual({ kind: 'validation', fields: ['amount', 'students'] });
  });

  it('falls back on the status, and a lost answer is a retry', () => {
    expect(toCoinGrantFailure(apiError(403))).toEqual({ kind: 'forbidden' });
    expect(toCoinGrantFailure(apiError(404))).toEqual({ kind: 'disabled' });
    expect(toCoinGrantFailure(apiError(503))).toEqual({ kind: 'retry' });
    expect(toCoinGrantFailure(new HttpErrorResponse({ status: 0 }))).toEqual({ kind: 'retry' });
  });

  it('drops the grant id only after an id conflict', () => {
    expect(keepsGrantId({ kind: 'idConflict' })).toBe(false);
    expect(keepsGrantId({ kind: 'retry' })).toBe(true);
    expect(keepsGrantId({ kind: 'noEligible' })).toBe(true);
  });
});

describe('skipReasonKey', () => {
  it('translates the known reasons and never shows a raw one', () => {
    expect(skipReasonKey('ACCOUNT_INACTIVE')).toBe(
      'accounting.coinAdjustment.skipped.reason.ACCOUNT_INACTIVE',
    );
    expect(skipReasonKey('SOMETHING_NEW')).toBe('accounting.coinAdjustment.skipped.reason.unknown');
  });
});
