import { TestBed } from '@angular/core/testing';
import { Observable, defer, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService, RequestOptions } from '../http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../interceptors/auth.interceptor';
import { MiniProfile } from '../models/mini-profile.model';
import { MINI_PROFILE_TTL_MS, MiniProfileService } from './mini-profile.service';

const CARD: MiniProfile = { id: 'u-1', firstNames: 'Ana', lastNames: 'Torres' };

class HttpGenericServiceStub {
  calls: string[] = [];
  options: RequestOptions[] = [];
  next: () => Observable<unknown> = () => of(CARD);

  get<T>(endpoint: string, options: RequestOptions = {}): Observable<T> {
    return defer(() => {
      this.calls.push(endpoint);
      this.options.push(options);
      return this.next() as Observable<T>;
    });
  }
}

describe('MiniProfileService', () => {
  let service: MiniProfileService;
  let http: HttpGenericServiceStub;

  beforeEach(() => {
    vi.useFakeTimers();
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(MiniProfileService);
  });

  afterEach(() => vi.useRealTimers());

  it('asks the mini endpoint of that account', () => {
    service.get('u 1').subscribe();
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]).toMatch(/\/api\/users\/profile\/u%201\/mini$/);
  });

  it('keeps the global error toast quiet: the card reports its own failure', () => {
    service.get('u-1').subscribe();
    expect(http.options[0].context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reuses the card while it is fresh', () => {
    service.get('u-1').subscribe();
    service.get('u-1').subscribe();
    expect(http.calls).toHaveLength(1);
  });

  it('keeps one card per account', () => {
    service.get('u-1').subscribe();
    service.get('u-2').subscribe();
    expect(http.calls).toHaveLength(2);
  });

  it('asks again once the card is stale', () => {
    service.get('u-1').subscribe();
    vi.advanceTimersByTime(MINI_PROFILE_TTL_MS + 1);
    service.get('u-1').subscribe();
    expect(http.calls).toHaveLength(2);
  });

  it('forgets a failed request so the next opening retries', () => {
    http.next = (): Observable<never> => throwError(() => new Error('down'));
    service.get('u-1').subscribe({ error: () => undefined });

    http.next = (): Observable<MiniProfile> => of(CARD);
    let card: MiniProfile | undefined;
    service.get('u-1').subscribe(value => (card = value));

    expect(http.calls).toHaveLength(2);
    expect(card).toEqual(CARD);
  });
});
