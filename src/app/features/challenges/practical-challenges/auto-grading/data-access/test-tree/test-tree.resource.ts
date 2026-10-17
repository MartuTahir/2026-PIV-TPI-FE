import { Signal, computed, effect, inject, linkedSignal } from '@angular/core';

import { HttpGenericService } from '../../../../../../core/http';
import { skipCaseConversion } from '../../../../../../core/interceptors/case-converter.interceptor';

import { TestClass, TestTreeWire, mapTestTree } from './test-tree.models';

/**
 * Test tree of a challenge, relative to `environment.apiUrl` (`/api`).
 * The real owner and path are not defined yet (HU-8.5-T2); it follows the `engine-challenge`
 * challenge paths and the mock server serves it (`mock-server/test-tree-api.mjs`).
 * @param challengeId the challenge identifier
 * @returns the test tree endpoint path
 */
export const testTreeEndpoint = (challengeId: string): string =>
  `/engine-challenge/challenges/${challengeId}/test-tree`;

/** After this long without an answer the tree is given up and the cards are typed by hand. */
export const TEST_TREE_TIMEOUT_MS = 8000;

/**
 * UI state of the test tree: `loading` while it is requested, `tree` when it has classes and
 * `manual` when there is none (no challenge or profile, 404, any error, no classes or timeout).
 */
export type TestTreeStatus = 'loading' | 'tree' | 'manual';

/** Read-only view of the test tree query. */
export interface TestTreeState {
  readonly status: Signal<TestTreeStatus>;
  /** Classes of the tree; empty unless `status` is `tree`. */
  readonly classes: Signal<readonly TestClass[]>;
}

const NO_CLASSES: readonly TestClass[] = [];

/**
 * Reads the test tree of a challenge for a grading profile through `HttpGenericService.resource()`.
 * It requests again only when the challenge or the profile changes, and sends nothing while either
 * is missing. After {@link TEST_TREE_TIMEOUT_MS} without an answer the state falls back to `manual`
 * until the challenge or the profile changes; a late answer is discarded.
 * Must be called in an injection context.
 * @param challengeId the challenge whose test repository is read
 * @param profileId the selected grading profile
 * @returns the derived tree state
 */
export function testTreeResource(
  challengeId: Signal<string | null>,
  profileId: Signal<string | null>,
): TestTreeState {
  const http = inject(HttpGenericService);

  const query = computed(() => {
    const id = challengeId();
    const profile = profileId();
    return id && profile ? { id, profile } : null;
  });
  const queryKey = computed(() => {
    const current = query();
    return current ? `${current.id}\n${current.profile}` : null;
  });

  // Reset on every new challenge/profile pair.
  const timedOut = linkedSignal({ source: queryKey, computation: () => false });

  const tree = http.resource<TestTreeWire>(() => {
    const current = query();
    if (!current || timedOut()) {
      return undefined;
    }
    return {
      url: testTreeEndpoint(current.id),
      params: { profile: current.profile },
      context: skipCaseConversion(),
    };
  });

  effect(onCleanup => {
    queryKey();
    if (!tree.isLoading()) {
      return;
    }
    const timer = setTimeout(() => timedOut.set(true), TEST_TREE_TIMEOUT_MS);
    onCleanup(() => clearTimeout(timer));
  });

  const classes = computed(() => {
    if (!query() || timedOut() || tree.isLoading() || !tree.hasValue()) {
      return NO_CLASSES;
    }
    const wire = tree.value();
    return wire ? mapTestTree(wire).classes : NO_CLASSES;
  });

  const status = computed<TestTreeStatus>(() => {
    if (!query() || timedOut()) {
      return 'manual';
    }
    if (tree.isLoading()) {
      return 'loading';
    }
    if (tree.error()) {
      return 'manual';
    }
    if (!tree.hasValue()) {
      return 'loading';
    }
    return classes().length > 0 ? 'tree' : 'manual';
  });

  return { status, classes };
}
