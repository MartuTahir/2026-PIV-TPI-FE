import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { LoggerService } from '../../../core/logger/logger.service';
import { CommunityContextLoader } from './community-context.loader';
import type { CohortCommunity, CohortMe, Forum } from './community.models';
import { CommunityService } from './community.service';
import { CommunityStore } from './community.store';

const data = {
  me: { userId: 'u-1', cohortId: 'c-1' } as CohortMe,
  community: { cohortId: 'c-1' } as CohortCommunity,
  forums: [{ id: 'f-1', displayOrder: 1, isArchived: false }] as Forum[],
};

describe('CommunityContextLoader', () => {
  let service: { loadCohortData: ReturnType<typeof vi.fn> };
  let router: { parseUrl: ReturnType<typeof vi.fn>; navigateByUrl: ReturnType<typeof vi.fn> };
  let store: CommunityStore;
  let loader: CommunityContextLoader;

  beforeEach(() => {
    service = { loadCohortData: vi.fn() };
    router = {
      parseUrl: vi.fn((url: string) => ({ url }) as unknown as UrlTree),
      navigateByUrl: vi.fn(() => Promise.resolve(true)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CommunityService, useValue: service },
        { provide: Router, useValue: router },
        { provide: LoggerService, useValue: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } },
      ],
    });
    store = TestBed.inject(CommunityStore);
    loader = TestBed.inject(CommunityContextLoader);
  });

  it('fills the store and clears loading and error on success', () => {
    service.loadCohortData.mockReturnValue(of(data));
    store.setError('community.errorState');

    let result: unknown;
    loader.load('c-1').subscribe(value => (result = value));

    expect(result).toBe(true);
    expect(store.me()).toEqual(data.me);
    expect(store.isLoading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('keeps a transport failure in the store and lets the screen render', () => {
    service.loadCohortData.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    let result: unknown;
    loader.load('c-1').subscribe(value => (result = value));

    expect(result).toBe(true);
    expect(store.error()).toBe('community.errorState');
    expect(store.isLoading()).toBe(false);
  });

  it('answers a 403 with the access-denied route', () => {
    service.loadCohortData.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403 })),
    );

    let result: unknown;
    loader.load('c-1').subscribe(value => (result = value));

    expect(router.parseUrl).toHaveBeenCalledWith('/courses/c-1/community/access-denied');
    expect(result).toEqual({ url: '/courses/c-1/community/access-denied' });
    expect(store.error()).toBeNull();
  });

  it('retry loads the current cohort again and recovers from a previous error', () => {
    store.setCohortId('c-1');
    store.setError('community.errorState');
    service.loadCohortData.mockReturnValue(of(data));

    loader.retry();

    expect(service.loadCohortData).toHaveBeenCalledWith('c-1');
    expect(store.error()).toBeNull();
    expect(store.me()).toEqual(data.me);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('retry sends the user to access-denied when the retry comes back 403', () => {
    store.setCohortId('c-1');
    service.loadCohortData.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403 })),
    );

    loader.retry();

    expect(router.navigateByUrl).toHaveBeenCalledWith({
      url: '/courses/c-1/community/access-denied',
    });
  });

  it('retry does nothing without a cohort in the store', () => {
    loader.retry();

    expect(service.loadCohortData).not.toHaveBeenCalled();
  });
});
