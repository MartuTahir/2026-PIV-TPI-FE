import { HttpResourceRef, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { MarketplaceFilters, MarketplacePage } from '../types/challenge-marketplace';
import { ChallengeMarketplaceService } from './challenge-marketplace.service';

const endpoint = '/api/engine-challenge/challenges/marketplace';
const sharingUrl = '/api/engine-challenge/challenges/challenge-1/sharing';
const previewUrl = `${endpoint}/challenge-1/preview`;

/** Wire body exactly as the engine sends it (snake_case). */
const wirePage = {
  content: [
    {
      id: 'challenge-1',
      title: 'Recursión básica',
      difficulty: 'MEDIUM',
      type: 'THEORETICAL',
      author_id: 'teacher-1',
      source_version: 3,
      sharing_id: 'sharing-1',
      shared_at: '2026-10-11T15:00:00Z',
    },
  ],
  page: 0,
  size: 12,
  total_elements: 1,
  total_pages: 1,
};

/** Preview response exactly as the engine sends it; payload remains free-form JSON. */
const wirePreview = {
  id: 'challenge-1',
  title: 'Recursión básica',
  difficulty: 'MEDIUM',
  type: 'THEORETICAL',
  author_id: 'teacher-1',
  source_version: 3,
  sharing_id: 'sharing-1',
  shared_at: '2026-10-11T15:00:00Z',
  revision_current: false,
  total_points: 10,
  correction: 'IMMEDIATE',
  grade_scale: 10,
  quiz_mode: 'STANDARD',
  presentation_mode: 'CLASSIC',
  navigation: 'FREE',
  level_kind: 'WALKWAY',
  questions: [
    {
      order: 1,
      points: 10,
      type: 'MULTIPLE_CHOICE',
      statement: '¿Qué es la recursión?',
      payload: { options: ['Una llamada a sí misma'], option_ids: ['internal-1'] },
    },
  ],
};

describe('ChallengeMarketplaceService', () => {
  let service: ChallengeMarketplaceService;
  let http: HttpTestingController;
  const filters = signal<MarketplaceFilters | undefined>({ page: 0, size: 12 });
  let resource: HttpResourceRef<MarketplacePage | undefined>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
      ],
    });
    service = TestBed.inject(ChallengeMarketplaceService);
    http = TestBed.inject(HttpTestingController);
    filters.set({ page: 0, size: 12 });
    resource = TestBed.runInInjectionContext(() => service.getMarketplaceResource(() => filters()));
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  function pending(): TestRequest {
    TestBed.tick();
    return http.expectOne(request => request.url === endpoint);
  }

  it('reads the catalog with a GET and maps the snake_case page to camelCase', async () => {
    const request = pending();
    expect(request.request.method).toBe('GET');
    // The page shows a failed catalog in its own callout.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(wirePage);
    await TestBed.inject(ApplicationRef).whenStable();

    const page = resource.value();
    expect(page?.totalElements).toBe(1);
    expect(page?.totalPages).toBe(1);
    expect(page?.content[0]).toEqual({
      id: 'challenge-1',
      title: 'Recursión básica',
      difficulty: 'MEDIUM',
      type: 'THEORETICAL',
      authorId: 'teacher-1',
      sourceVersion: 3,
      sharingId: 'sharing-1',
      sharedAt: '2026-10-11T15:00:00Z',
    });
  });

  it('always sends the page and the size, and nothing else when no filter is active', () => {
    const params = pending().request.params;

    expect(params.get('page')).toBe('0');
    expect(params.get('size')).toBe('12');
    expect(params.keys().sort()).toEqual(['page', 'size']);
  });

  it('sends title, difficulty and author in the names the engine expects', () => {
    filters.set({
      page: 2,
      size: 12,
      title: '  recursión ',
      difficulty: 'ADVANCED',
      author: ' teacher-1 ',
    });
    const params = pending().request.params;

    expect(params.get('page')).toBe('2');
    expect(params.get('title')).toBe('recursión');
    expect(params.get('difficulty')).toBe('ADVANCED');
    expect(params.get('author')).toBe('teacher-1');
    expect(params.has('author_id')).toBe(false);
  });

  it('omits blank filters and the ALL difficulty', () => {
    filters.set({ page: 0, size: 12, title: '   ', difficulty: 'ALL', author: '' });
    const params = pending().request.params;

    expect(params.has('title')).toBe(false);
    expect(params.has('difficulty')).toBe(false);
    expect(params.has('author')).toBe(false);
  });

  it('keeps the page size inside the range the engine accepts', () => {
    filters.set({ page: -3, size: 500 });
    const params = pending().request.params;

    expect(params.get('page')).toBe('0');
    expect(params.get('size')).toBe('100');
  });

  it('raises a size below one to one', () => {
    filters.set({ page: 0, size: 0 });

    expect(pending().request.params.get('size')).toBe('1');
  });

  it('sends no request while the filters are undefined', () => {
    filters.set(undefined);
    TestBed.tick();

    http.expectNone(request => request.url === endpoint);
    expect(resource.value()).toBeUndefined();
  });

  it('loads a preview and maps its contract fields while preserving its free-form payload', async () => {
    pending().flush(wirePage);
    const challengeId = signal<string | undefined>('challenge-1');
    const preview = TestBed.runInInjectionContext(() =>
      service.getPreviewResource(() => challengeId()),
    );
    TestBed.tick();
    const request = http.expectOne(previewUrl);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(wirePreview);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(preview.value()).toEqual({
      id: 'challenge-1',
      title: 'Recursión básica',
      difficulty: 'MEDIUM',
      type: 'THEORETICAL',
      authorId: 'teacher-1',
      sourceVersion: 3,
      sharingId: 'sharing-1',
      sharedAt: '2026-10-11T15:00:00Z',
      revisionCurrent: false,
      totalPoints: 10,
      correction: 'IMMEDIATE',
      gradeScale: 10,
      quizMode: 'STANDARD',
      presentationMode: 'CLASSIC',
      navigation: 'FREE',
      levelKind: 'WALKWAY',
      questions: [
        {
          order: 1,
          points: 10,
          type: 'MULTIPLE_CHOICE',
          statement: '¿Qué es la recursión?',
          payload: { options: ['Una llamada a sí misma'], optionIds: ['internal-1'] },
        },
      ],
    });
  });

  it('does not request a preview without an id and encodes the id when it is set', () => {
    pending().flush(wirePage);
    const challengeId = signal<string | undefined>(undefined);
    const preview = TestBed.runInInjectionContext(() =>
      service.getPreviewResource(() => challengeId()),
    );
    TestBed.tick();
    http.expectNone(request => request.url.includes('/preview'));
    expect(preview.value()).toBeUndefined();

    challengeId.set('a/b');
    TestBed.tick();
    http.expectOne(`${endpoint}/a%2Fb/preview`).flush({ ...wirePreview, id: 'a/b' });
  });

  it('requests again when a filter signal changes', () => {
    pending().flush(wirePage);
    filters.set({ page: 1, size: 12 });

    expect(pending().request.params.get('page')).toBe('1');
  });

  it('publishes with a PUT to the sharing route and maps the snake_case answer', () => {
    pending().flush(wirePage);
    let shared: unknown;
    service.publish('challenge-1').subscribe(value => (shared = value));

    const request = http.expectOne(sharingUrl);
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      challenge_id: 'challenge-1',
      sharing_id: 'sharing-1',
      shared_at: '2026-10-11T15:00:00Z',
      shared_version: 3,
    });

    expect(shared).toEqual({
      challengeId: 'challenge-1',
      sharingId: 'sharing-1',
      sharedAt: '2026-10-11T15:00:00Z',
      sharedVersion: 3,
    });
  });

  it('withdraws with a DELETE to the sharing route', () => {
    pending().flush(wirePage);
    let done = false;
    service.withdraw('challenge-1').subscribe({ complete: () => (done = true) });

    const request = http.expectOne(sharingUrl);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(done).toBe(true);
  });

  it('encodes the challenge id in the sharing route', () => {
    pending().flush(wirePage);
    service.withdraw('a/b').subscribe();

    http.expectOne('/api/engine-challenge/challenges/a%2Fb/sharing').flush(null);
  });

  it('exposes the server error so the page can show its error state', async () => {
    pending().flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.error()).toBeTruthy();
  });
});
