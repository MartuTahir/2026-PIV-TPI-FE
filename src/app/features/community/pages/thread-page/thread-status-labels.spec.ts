import { describe, expect, it } from 'vitest';

import type { PostStatus } from '../../data-access/community.models';
import { en, es } from '../../../../core/i18n/dictionaries.testing';

/**
 * The thread badge reads `community.thread.status.<status>`; the key is built at run time, so a
 * missing one shows the raw key. The record makes a new `PostStatus` fail to compile here.
 */
const STATUSES: Record<PostStatus, true> = {
  OPEN: true,
  ANSWERED: true,
  SOLVED: true,
  CLOSED: true,
  LOCKED: true,
  DUPLICATE: true,
  HIDDEN: true,
};

describe('thread status labels', () => {
  it.each([
    ['es', es.community.thread.status],
    ['en', en.community.thread.status],
  ])('has a %s label for every post status', (_, labels: Record<string, string>) => {
    for (const status of Object.keys(STATUSES)) {
      expect(labels[status], status).toBeTruthy();
    }
  });

  it('labels a hidden thread «OCULTO»', () => {
    expect(es.community.thread.status.HIDDEN).toBe('OCULTO');
  });
});
