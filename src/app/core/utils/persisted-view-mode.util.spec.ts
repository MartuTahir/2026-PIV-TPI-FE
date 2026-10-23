import { vi } from 'vitest';

import { persistViewMode, readPersistedViewMode } from './persisted-view-mode.util';

const KEY = 'tpi.test.view-mode';

describe('persisted view mode', () => {
  beforeEach(() => {
    localStorage.removeItem(KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(KEY);
  });

  describe('readPersistedViewMode', () => {
    it('uses the fallback on a first visit', () => {
      expect(readPersistedViewMode(KEY, 'list')).toBe('list');
      expect(readPersistedViewMode(KEY, 'cards')).toBe('cards');
    });

    it('returns what the screen remembered, whatever the fallback is', () => {
      localStorage.setItem(KEY, 'cards');
      expect(readPersistedViewMode(KEY, 'list')).toBe('cards');

      localStorage.setItem(KEY, 'list');
      expect(readPersistedViewMode(KEY, 'cards')).toBe('list');
    });

    it('ignores a corrupt or foreign value instead of rendering an unknown layout', () => {
      for (const corrupt of ['', 'grid', 'LIST', 'null', '{"mode":"cards"}', ' cards']) {
        localStorage.setItem(KEY, corrupt);
        expect(readPersistedViewMode(KEY, 'list')).toBe('list');
      }
    });

    it('falls back when browser storage cannot be read', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });

      expect(readPersistedViewMode(KEY, 'cards')).toBe('cards');
    });

    it('keeps the key of one screen independent from the others', () => {
      localStorage.setItem(KEY, 'cards');

      expect(readPersistedViewMode(KEY + '.other', 'list')).toBe('list');
    });
  });

  describe('persistViewMode', () => {
    it('writes the layout under the screen key', () => {
      persistViewMode(KEY, 'cards');

      expect(localStorage.getItem(KEY)).toBe('cards');
      expect(readPersistedViewMode(KEY, 'list')).toBe('cards');
    });

    it('overwrites the previous choice', () => {
      persistViewMode(KEY, 'cards');
      persistViewMode(KEY, 'list');

      expect(localStorage.getItem(KEY)).toBe('list');
    });

    it('does not throw when storage rejects the write', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      });

      expect(() => persistViewMode(KEY, 'cards')).not.toThrow();
    });
  });
});
