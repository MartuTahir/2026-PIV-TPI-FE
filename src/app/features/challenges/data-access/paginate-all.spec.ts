import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { HttpGenericService, SKIP_ERROR_TOAST, skipErrorToast } from '../../../core/http';
import { paginateAll } from './paginate-all';

const endpoint = '/course/course-cohorts/cohort-1/enrollments';
const url = '/api' + endpoint;

describe('paginateAll', () => {
  let http: HttpGenericService;
  let testing: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpGenericService);
    testing = TestBed.inject(HttpTestingController);
  });
  afterEach(() => testing.verify());

  it('returns the single page content', () => {
    let result: string[] | undefined;
    paginateAll<string>(http, endpoint).subscribe(value => (result = value));

    testing
      .expectOne(url + '?page=0&size=100')
      .flush({ content: ['a', 'b'], page: 0, total_pages: 1 });

    expect(result).toEqual(['a', 'b']);
  });

  it('concatenates every page in order', () => {
    let result: string[] | undefined;
    paginateAll<string>(http, endpoint).subscribe(value => (result = value));

    testing.expectOne(url + '?page=0&size=100').flush({ content: ['a'], page: 0, total_pages: 3 });
    testing.expectOne(url + '?page=1&size=100').flush({ content: ['b'], page: 1, total_pages: 3 });
    testing.expectOne(url + '?page=2&size=100').flush({ content: ['c'], page: 2, total_pages: 3 });

    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('sends the caller context with every page', () => {
    paginateAll<string>(http, endpoint, skipErrorToast()).subscribe();

    const first = testing.expectOne(url + '?page=0&size=100');
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush({ content: ['a'], page: 0, total_pages: 2 });
    const second = testing.expectOne(url + '?page=1&size=100');
    expect(second.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    second.flush({ content: ['b'], page: 1, total_pages: 2 });
  });

  it('rejects a repeated page instead of looping indefinitely', () => {
    const error = vi.fn();
    paginateAll<string>(http, endpoint).subscribe({ error });

    testing.expectOne(url + '?page=0&size=100').flush({ content: ['a'], page: 0, total_pages: 2 });
    testing.expectOne(url + '?page=1&size=100').flush({ content: ['b'], page: 0, total_pages: 2 });

    expect(error).toHaveBeenCalled();
  });
});
