import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BackendLivesMovement } from '../../data-access/accounting-http/backend-accounting.dto';
import { SETTLE_RETRY_MS } from '../../data-access/attempt-rewards';
import { AttemptLifeComponent } from './attempt-life.component';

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

describe('AttemptLifeComponent', () => {
  let fixture: ComponentFixture<AttemptLifeComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AttemptLifeComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpGenericService,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttemptLifeComponent);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function render(ready: boolean): void {
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.componentRef.setInput('ready', ready);
    fixture.detectChanges();
  }

  async function livesAnswer(content: BackendLivesMovement[]): Promise<void> {
    http
      .expectOne(req => req.url === LIVES_URL)
      .flush({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('renders nothing and reads nothing before the result', () => {
    render(false);

    expect(text()).toBe('');
    http.expectNone(req => req.url === LIVES_URL);
  });

  it('says the attempt cost a life when its deduction is in the ledger', async () => {
    render(true);

    expect(host().querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Revisando si el intento te costó una vida',
    );
    await livesAnswer([deduction('att-1')]);

    expect(text()).toContain('Perdiste 1 vida');
    expect(text()).toContain('−1');
  });

  it('says it could not check the life, instead of loading, when the ledger fails', async () => {
    render(true);
    http
      .expectOne(req => req.url === LIVES_URL)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host().querySelector('generic-skeleton')).toBeNull();
    expect(text()).toContain('No pudimos revisar si el intento te costó una vida');
    expect(text()).toContain('—');
  });

  it('says at once that an approved attempt cost no life, without reading the ledger', () => {
    fixture.componentRef.setInput('approved', true);
    render(true);

    expect(text()).toContain('No perdiste vidas');
    http.expectNone(req => req.url === LIVES_URL);
  });

  it('reads the ledger from the start of the attempt, so an old one is found too', async () => {
    fixture.componentRef.setInput('startedAt', '2026-09-01T10:00:00Z');
    render(true);

    const read = http.expectOne(req => req.url === LIVES_URL);
    expect(read.request.params.get('from')).toBe('2026-09-01T10:00:00.000Z');
    read.flush({
      content: [deduction('att-1')],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('Perdiste 1 vida');
  });

  it('does not infer the life outcome when a recent attempt has no confirmed deduction', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentRef.setInput('startedAt', '2026-09-01T10:00:00Z');
    render(true);
    await livesAnswer([deduction('another-attempt')]);

    expect(text()).not.toContain('No perdiste vidas');
    for (const wait of SETTLE_RETRY_MS) {
      vi.advanceTimersByTime(wait);
      fixture.detectChanges();
      await livesAnswer([deduction('another-attempt')]);
    }

    expect(text()).toContain('No pudimos revisar si el intento te costó una vida');
    vi.advanceTimersByTime(60_000);
    http.expectNone(req => req.url === LIVES_URL);
  });

  it('cannot tell without the start of the attempt: the deduction may be older than the last day', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(true);
    await livesAnswer([]);
    for (const wait of SETTLE_RETRY_MS) {
      vi.advanceTimersByTime(wait);
      fixture.detectChanges();
      await livesAnswer([]);
    }

    expect(text()).not.toContain('No perdiste vidas');
    expect(text()).toContain('No pudimos revisar si el intento te costó una vida');
  });

  it('does not wait for an old result to settle: it was settled long ago', async () => {
    fixture.componentRef.setInput('startedAt', '2026-09-01T10:00:00Z');
    fixture.componentRef.setInput('completedAt', '2026-09-01T11:00:00Z');
    render(true);
    await livesAnswer([deduction('another-attempt')]);

    expect(text()).toContain('No perdiste vidas');
    expect(host().querySelector('generic-skeleton')).toBeNull();
    http.expectNone(req => req.url === LIVES_URL);
  });

  it('does not claim no life was lost when the ledger read was cut', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(true);
    // More movements than were read: the deduction may be among the ones left out.
    const cut = (): void =>
      http
        .expectOne(req => req.url === LIVES_URL)
        .flush({
          content: [deduction('another-attempt')],
          page: 0,
          size: 100,
          totalElements: 2000,
          totalPages: 1,
        });
    cut();
    await fixture.whenStable();
    for (const wait of SETTLE_RETRY_MS) {
      vi.advanceTimersByTime(wait);
      fixture.detectChanges();
      cut();
      await fixture.whenStable();
    }
    fixture.detectChanges();

    expect(text()).not.toContain('No perdiste vidas');
    expect(text()).toContain('No pudimos revisar si el intento te costó una vida');
  });
});
