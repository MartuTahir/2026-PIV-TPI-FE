import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { SKIP_CASE_CONVERSION } from '../../../../../../core/interceptors/case-converter.interceptor';

import { mapTestTree } from './test-tree.models';
import { TEST_TREE_TIMEOUT_MS, TestTreeState, testTreeResource } from './test-tree.resource';
import { TEST_TREE_OK_FIXTURE } from './testing/test-tree-ok.fixture';

const TREE_URL = '/api/engine-challenge/challenges/tree-ok/test-tree';

const matchTree =
  (challengeId: string, profile: string) =>
  (req: { url: string; params: { get(name: string): string | null } }): boolean =>
    req.url === `/api/engine-challenge/challenges/${challengeId}/test-tree` &&
    req.params.get('profile') === profile;

/** Lets the resource process a flushed response. */
const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

describe('testTreeResource', () => {
  let http: HttpTestingController;
  const challengeId = signal<string | null>('tree-ok');
  const profileId = signal<string | null>('java21-junit');

  const create = (): TestTreeState =>
    TestBed.runInInjectionContext(() => testTreeResource(challengeId, profileId));

  beforeEach(() => {
    challengeId.set('tree-ok');
    profileId.set('java21-junit');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  it('is loading while the tree is requested, then exposes its classes', async () => {
    const tree = create();
    TestBed.tick();

    const req = http.expectOne(matchTree('tree-ok', 'java21-junit'));
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(tree.status()).toBe('loading');
    expect(tree.classes()).toEqual([]);

    req.flush(TEST_TREE_OK_FIXTURE);
    await settle();

    expect(tree.status()).toBe('tree');
    expect(tree.classes()).toEqual(mapTestTree(TEST_TREE_OK_FIXTURE).classes);
    expect(tree.classes().map(testClass => testClass.methods.length)).toEqual([6, 3, 2, 1]);
  });

  it('falls back to manual mode when the tree has no classes', async () => {
    const tree = create();
    TestBed.tick();

    http
      .expectOne(matchTree('tree-ok', 'java21-junit'))
      .flush({ profile: 'java21-junit', classes: [] });
    await settle();

    expect(tree.status()).toBe('manual');
    expect(tree.classes()).toEqual([]);
  });

  it('falls back to manual mode on a 404 problem', async () => {
    challengeId.set('tree-404');
    const tree = create();
    TestBed.tick();

    http
      .expectOne(matchTree('tree-404', 'java21-junit'))
      .flush(
        { type: 'about:blank', title: 'test_tree_not_found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    await settle();

    expect(tree.status()).toBe('manual');
    expect(tree.classes()).toEqual([]);
  });

  it('falls back to manual mode on a server error', async () => {
    challengeId.set('tree-500');
    const tree = create();
    TestBed.tick();

    http
      .expectOne(matchTree('tree-500', 'java21-junit'))
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await settle();

    expect(tree.status()).toBe('manual');
  });

  it('stays loading for a slow answer, then falls back to manual mode after 8 s for good', async () => {
    vi.useFakeTimers();
    challengeId.set('tree-slow');
    const tree = create();
    TestBed.tick();

    const req = http.expectOne(matchTree('tree-slow', 'java21-junit'));
    vi.advanceTimersByTime(TEST_TREE_TIMEOUT_MS - 1);
    TestBed.tick();
    expect(TEST_TREE_TIMEOUT_MS).toBe(8000);
    expect(tree.status()).toBe('loading');

    vi.advanceTimersByTime(1);
    TestBed.tick();

    expect(tree.status()).toBe('manual');
    expect(tree.classes()).toEqual([]);

    // A late answer is discarded: the cards stay in manual mode.
    vi.useRealTimers();
    req.flush(TEST_TREE_OK_FIXTURE);
    await settle();

    expect(tree.status()).toBe('manual');
    expect(tree.classes()).toEqual([]);
  });

  it('sends no request while the challenge or the profile is missing', () => {
    challengeId.set(null);
    const tree = create();
    TestBed.tick();
    http.expectNone(() => true);
    expect(tree.status()).toBe('manual');

    challengeId.set('tree-ok');
    profileId.set(null);
    TestBed.tick();
    http.expectNone(() => true);
    expect(tree.status()).toBe('manual');
  });

  it('re-fetches only when the challenge or the profile changes', async () => {
    const tree = create();
    TestBed.tick();
    http.expectOne(TREE_URL + '?profile=java21-junit').flush(TEST_TREE_OK_FIXTURE);
    await settle();

    challengeId.set('tree-ok');
    TestBed.tick();
    http.expectNone(() => true);
    expect(tree.status()).toBe('tree');

    profileId.set('java17-junit');
    TestBed.tick();
    http.expectOne(matchTree('tree-ok', 'java17-junit')).flush(TEST_TREE_OK_FIXTURE);
    await settle();

    challengeId.set('another');
    TestBed.tick();
    http.expectOne(matchTree('another', 'java17-junit')).flush(TEST_TREE_OK_FIXTURE);
    await settle();
    expect(tree.status()).toBe('tree');
  });
});
