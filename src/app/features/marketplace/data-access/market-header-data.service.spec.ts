import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { MarketHeaderDataService } from './market-header-data.service';

describe('market assigned courses', () => {
  const user = signal<{ id: string } | null>(null);
  let http: HttpTestingController;
  let service: MarketHeaderDataService;
  beforeEach(() => {
    user.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: user } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(MarketHeaderDataService);
  });
  afterEach(() => http.verify());
  it('does not query without a session', () => {
    TestBed.tick();
    http.expectNone(() => true);
  });
  it('asks for the courses quietly: the header is on every market screen and must not toast', () => {
    user.set({ id: 'u-1' });
    TestBed.tick();

    const request = http.expectOne('/api/course/course-cohorts/me?page=0&size=100');

    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ content: [], totalPages: 1 });
  });

  it('reads every membership page independently of Accounting', async () => {
    user.set({ id: 'u-1' });
    TestBed.tick();
    http.expectOne('/api/course/course-cohorts/me?page=0&size=100').flush({
      content: [{ id: 'c-1', courseBaseName: 'Primero', status: 'ACTIVE' }],
      totalPages: 2,
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne('/api/course/course-cohorts/me?page=1&size=100').flush({
      content: [{ id: 'c-2', courseBaseName: 'Sin cuenta', status: 'ACTIVE' }],
      totalPages: 2,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(service.courses().map(course => course.id)).toEqual(['c-1', 'c-2']);
    http.expectNone(request => request.url.includes('/accounting/'));
    user.set(null);
    TestBed.tick();
    expect(service.courses()).toEqual([]);
  });
});
