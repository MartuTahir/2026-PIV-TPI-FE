import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readRoadmapsView, storeRoadmapsView } from './roadmaps-view-preference';

describe('roadmaps view preference', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('uses the management list when no preference exists', () => {
    expect(readRoadmapsView()).toBe('list');
  });

  it('remembers cards and allows changing back to list', () => {
    storeRoadmapsView('cards');
    expect(readRoadmapsView()).toBe('cards');
    storeRoadmapsView('list');
    expect(readRoadmapsView()).toBe('list');
  });

  it('ignores an invalid persisted preference', () => {
    localStorage.setItem('tpi.view.roadmap.course-roadmaps', 'unexpected');
    expect(readRoadmapsView()).toBe('list');
  });

  it('falls back when reading storage fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    expect(readRoadmapsView()).toBe('list');
  });

  it('keeps the screen usable when persisting the preference fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    expect(() => storeRoadmapsView('cards')).not.toThrow();
  });

  it('tolerates an unavailable storage object', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readRoadmapsView()).toBe('list');
    expect(() => storeRoadmapsView('cards')).not.toThrow();
  });
});
