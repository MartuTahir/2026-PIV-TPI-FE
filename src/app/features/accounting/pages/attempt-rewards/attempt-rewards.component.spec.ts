import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BackendLivesMovement } from '../../data-access/accounting-http/backend-accounting.dto';
import { SETTLE_RETRY_MS } from '../../data-access/attempt-rewards';
import { AttemptRewardsComponent } from './attempt-rewards.component';

const MOTOR_URL = '/api/engine-challenge/challenges/chal-1/intentos/att-1';
const LIVES_URL = '/api/accounting/courses/c-1/accounts/me/lives-movements';

function deduction(attemptId: string): BackendLivesMovement {
  return {
    id: `m-${attemptId}`,
    quantity: -1,
    livesAfter: 2,
    movementType: 'CHALLENGE_DEDUCT',
    sourceReferenceId: attemptId,
    description: null,
    createdDatetime: '2026-10-30T07:45:54Z',
    reversionOfId: null,
    reversedByEntryId: null,
  };
}

describe('AttemptRewardsComponent', () => {
  let fixture: ComponentFixture<AttemptRewardsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AttemptRewardsComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpGenericService,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttemptRewardsComponent);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function render(settled: boolean): void {
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.componentRef.setInput('challengeId', 'chal-1');
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.componentRef.setInput('settled', settled);
    fixture.detectChanges();
  }

  /**
   * Runs the effects after an answer. Motor and the lives ledger are read at the same time and the
   * test answers them one by one: `whenStable` would wait for the other, so only the effects run.
   */
  async function settle(): Promise<void> {
    for (let turn = 0; turn < 5; turn++) {
      await Promise.resolve();
      TestBed.tick();
    }
    fixture.detectChanges();
  }

  async function motorAnswers(body: object): Promise<void> {
    http.expectOne(MOTOR_URL).flush(body);
    await settle();
  }

  async function livesAnswer(content: BackendLivesMovement[]): Promise<void> {
    http
      .expectOne(req => req.url === LIVES_URL)
      .flush({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });
    await settle();
  }

  const card = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="attempt-rewards"]');
  const text = (): string => card()?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('renders nothing and reads nothing while the attempt runs', () => {
    render(false);

    expect(card()).toBeNull();
    http.expectNone(MOTOR_URL);
  });

  it('draws the three boxes as placeholders and reads the life at the same time as Motor', () => {
    render(true);

    expect(card()?.querySelectorAll('generic-skeleton').length).toBe(3);
    expect(card()?.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Calculando las recompensas del intento',
    );
    http.expectOne(MOTOR_URL).flush({ status: 'COMPLETED', coins: 500, experience: 250 });
    http.expectOne(req => req.url === LIVES_URL).flush({ content: [] });
  });

  it('shows the coins, the experience and the life the attempt cost', async () => {
    render(true);
    await livesAnswer([deduction('att-1')]);
    await motorAnswers({ status: 'COMPLETED', coins: '500.00', experience: 250 });

    expect(text()).toContain('Recompensas del intento');
    expect(text()).toContain('+500');
    expect(text()).toContain('+250');
    expect(text()).toContain('Perdiste 1 vida');
  });

  it('says it could not get the coins and the experience, instead of loading, when Motor fails', async () => {
    render(true);
    await livesAnswer([deduction('att-1')]);
    http.expectOne(MOTOR_URL).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(card()?.querySelector('generic-skeleton')).toBeNull();
    expect(text()).toContain('No pudimos traer las monedas y la experiencia del intento');
    expect(text()).toContain('Perdiste 1 vida');
  });

  it('waits for the correction, reading Motor again on its own', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(true);
    await livesAnswer([deduction('att-1')]);
    await motorAnswers({ status: 'SUBMITTED', coins: null, experience: null });

    expect(text()).not.toContain('+');
    vi.advanceTimersByTime(SETTLE_RETRY_MS[0]);
    fixture.detectChanges();
    await motorAnswers({ status: 'COMPLETED', coins: 0, experience: 100 });

    expect(text()).toContain('+0');
    expect(text()).toContain('+100');
  });

  it('says the rewards come with the correction while the professor has not graded it', () => {
    fixture.componentRef.setInput('pending', true);
    render(true);

    expect(text()).toContain('Las recompensas se calculan cuando se corrija el intento.');
    expect(card()?.querySelector('generic-skeleton')).toBeNull();
    http.expectNone(MOTOR_URL);
    http.expectNone(req => req.url === LIVES_URL);
  });

  it('stops waiting, and says so, when Motor still has no award after the retries', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(true);
    await livesAnswer([deduction('att-1')]);
    await motorAnswers({ status: 'SUBMITTED', coins: null, experience: null });
    for (const wait of SETTLE_RETRY_MS) {
      vi.advanceTimersByTime(wait);
      fixture.detectChanges();
      await motorAnswers({ status: 'SUBMITTED', coins: null, experience: null });
    }

    expect(text()).toContain('Las recompensas se calculan cuando se corrija el intento.');
    vi.advanceTimersByTime(60_000);
    http.expectNone(MOTOR_URL);
  });
});
