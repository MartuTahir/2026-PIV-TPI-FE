import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/http';
import { ToastService } from '../../../core/services/toast.service';
import { provideFakeI18n } from '../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../core/services/permissions.service';
import { TokenStoreService } from '../../../core/services/token-store.service';

import { TeachingOptionsService } from './teaching-options.service';

describe('TeachingOptionsService', () => {
  const enabled = signal(true);
  const userId = signal<string | null>('professor-1');
  let service: TeachingOptionsService;
  let http: HttpTestingController;
  const settle = async (): Promise<void> => {
    await Promise.resolve();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  };
  const list = (ids: string[], totalPages = 1) => ({
    content: ids.map(id => ({
      id,
      courseBaseName: 'Programming',
      status: 'ACTIVE',
      professorRole: 'PROFESSOR',
    })),
    page: 0,
    size: 100,
    totalPages,
    totalElements: ids.length,
  });
  const detail = (id: string) => ({
    id,
    courseBaseId: 'course-1',
    courseBaseName: null,
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-11-30',
  });

  beforeEach(() => {
    enabled.set(true);
    userId.set('professor-1');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: () => enabled() } },
        { provide: TokenStoreService, useValue: { userId } },
        { provide: ToastService, useValue: { warning: vi.fn(), error: vi.fn(), success: vi.fn() } },
      ],
    });
    service = TestBed.inject(TeachingOptionsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('stays idle for roles that cannot list cohorts', async () => {
    enabled.set(false);
    service.load();
    await settle();
    http.expectNone('/api/course/course-cohorts/me?page=0&size=100');
    expect(service.options().cohorts).toEqual([]);
  });

  it('loads every page and resolves course ids from details, caching across consumers', async () => {
    service.load();
    await settle();
    const first = http.expectOne('/api/course/course-cohorts/me?page=0&size=100');
    // Every screen that reads the cohorts shows its own failure.
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush(list(['cohort-1'], 2));
    await settle();
    const second = http.expectOne('/api/course/course-cohorts/me?page=1&size=100');
    expect(second.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    second.flush(list(['cohort-2'], 2));
    await settle();
    const cohort = http.expectOne('/api/course/course-cohorts/cohort-1');
    expect(cohort.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    cohort.flush(detail('cohort-1'));
    http.expectOne('/api/course/course-cohorts/cohort-2').flush(detail('cohort-2'));
    await settle();
    expect(service.options().courses.length).toBe(1);
    expect(service.options().cohorts.length).toBe(2);
    expect(service.options().courses[0].label).toBe('Programming');
    expect(service.options().cohorts[0].label).toContain('Programming');
    service.load();
    await settle();
    http.expectNone('/api/course/course-cohorts/me?page=0&size=100');
  });

  it('exposes an error without throwing from options and can reload', async () => {
    service.load();
    await settle();
    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush('unavailable', { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(service.error()).toBeTruthy();
    expect(service.options().cohorts).toEqual([]);
    service.reload();
    await settle();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush(list([]));
    await settle();
    expect(service.error()).toBeFalsy();
  });

  it('discards cached destinations after logout before another professor loads them', async () => {
    service.load();
    await settle();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush(list(['cohort-1']));
    await settle();
    http.expectOne('/api/course/course-cohorts/cohort-1').flush(detail('cohort-1'));
    await settle();
    expect(service.options().cohorts.length).toBe(1);
    userId.set(null);
    await settle();
    expect(service.options().cohorts).toEqual([]);
    userId.set('professor-2');
    await settle();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush(list([]));
    await settle();
    expect(service.options().cohorts).toEqual([]);
  });

  it('triggers a warning toast when details partially fail to load', async () => {
    const toast = TestBed.inject(ToastService);
    service.load();
    await settle();
    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush(list(['cohort-1', 'cohort-2']));
    await settle();
    http.expectOne('/api/course/course-cohorts/cohort-1').flush(detail('cohort-1'));
    http
      .expectOne('/api/course/course-cohorts/cohort-2')
      .flush('error', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(service.error()).toBeUndefined();
    expect(service.partial()).toBe(true);
    expect(service.options().cohorts.length).toBe(1);
  });

  it('keeps the cohorts of the pages that loaded when another page fails', async () => {
    service.load();
    await settle();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush(list(['cohort-1'], 2));
    await settle();
    http
      .expectOne('/api/course/course-cohorts/me?page=1&size=100')
      .flush('error', { status: 500, statusText: 'Server Error' });
    await settle();
    http.expectOne('/api/course/course-cohorts/cohort-1').flush(detail('cohort-1'));
    await settle();

    expect(service.error()).toBeUndefined();
    expect(service.options().cohorts.length).toBe(1);
  });

  it('reports an error, without the partial warning, when no cohort can be read', async () => {
    const toast = TestBed.inject(ToastService);
    service.load();
    await settle();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush(list(['cohort-1']));
    await settle();
    http
      .expectOne('/api/course/course-cohorts/cohort-1')
      .flush('error', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(service.error()).toBeTruthy();
    expect(service.partial()).toBe(false);
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
