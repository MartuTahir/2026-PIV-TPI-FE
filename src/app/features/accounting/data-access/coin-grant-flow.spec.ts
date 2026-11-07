import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../core/i18n/i18n-testing';
import type { CoinAdjustmentDraft } from './coin-adjustment';
import { CoinGrantFlow, type CoinGrantFlowHooks } from './coin-grant-flow';

const draft = (amount = 10): CoinAdjustmentDraft => ({
  mode: 'credit',
  recipients: { target: 'SELECTED', studentIds: ['s1', 's2'] },
  amount,
  concept: {
    code: 'CLASS_PARTICIPATION',
    label: 'Participación en clase',
    operations: ['CREDIT'],
    requiresReason: false,
  },
});

describe('CoinGrantFlow', () => {
  let flow: CoinGrantFlow;
  let http: HttpTestingController;
  let calls: string[];

  const hooks: CoinGrantFlowHooks = {
    studentName: id => (id === 's2' ? 'Gómez, Luis' : null),
    refreshPolicy: () => calls.push('policy'),
    done: () => calls.push('done'),
    applied: () => calls.push('applied'),
  };

  function send(next: CoinAdjustmentDraft): TestRequest {
    flow.ask(next);
    flow.confirm('c1', hooks);
    return http.expectOne(request => request.url.endsWith('/courses/c1/coin-grants'));
  }

  const grantIdOf = (request: TestRequest): unknown =>
    (request.request.body as Record<string, unknown>)['grantId'];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeI18n(),
        CoinGrantFlow,
      ],
    });
    flow = TestBed.inject(CoinGrantFlow);
    http = TestBed.inject(HttpTestingController);
    calls = [];
  });

  it('retries a lost adjustment with its grant id, and a changed one with a new id', () => {
    const first = send(draft());
    const id = grantIdOf(first);
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    expect(flow.failure()).toEqual({ kind: 'retry' });

    const retry = send(draft());
    expect(grantIdOf(retry)).toBe(id);
    retry.flush(null, { status: 503, statusText: 'Unavailable' });

    expect(grantIdOf(send(draft(20)))).not.toBe(id);
  });

  it('closes when everybody got it, and lists who was left out otherwise', () => {
    send(draft()).flush({
      operation: 'CREDIT',
      amount: 10,
      appliedCount: 1,
      skippedCount: 1,
      skipped: [{ studentId: 's2', reason: 'ACCOUNT_INACTIVE' }],
    });
    expect(calls).toEqual(['applied']);
    expect(flow.skipped()).toEqual([
      {
        id: 's2',
        name: 'Gómez, Luis',
        reasonKey: 'accounting.coinAdjustment.skipped.reason.ACCOUNT_INACTIVE',
      },
    ]);

    send(draft(5)).flush({
      operation: 'CREDIT',
      amount: 5,
      appliedCount: 2,
      skippedCount: 0,
      skipped: [],
    });
    expect(calls).toEqual(['applied', 'applied', 'done']);
  });

  it('reads the policy again when the cap changed under the panel', () => {
    send(draft()).flush(
      { status: 422, code: 'ACCOUNTING_COIN_GRANT_AMOUNT_LIMIT_EXCEEDED' },
      { status: 422, statusText: 'Unprocessable' },
    );
    expect(calls).toEqual(['policy']);
    expect(flow.failure()).toEqual({ kind: 'amountLimit' });
  });

  it('forgets the last adjustment on reset', () => {
    const first = send(draft());
    const id = grantIdOf(first);
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    flow.reset();
    expect(flow.failure()).toBeNull();
    expect(grantIdOf(send(draft()))).not.toBe(id);
  });
});
