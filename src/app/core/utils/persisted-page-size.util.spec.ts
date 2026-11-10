// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE_OPTIONS,
  DEFAULT_PAGE_SIZE_STORAGE_KEY,
  buildPageSizeOptions,
  parsePageSize,
  persistDefaultPageSize,
  persistPageSize,
  readConfiguredDefaultPageSize,
  readDefaultPageSize,
  readPersistedPageSize,
} from './persisted-page-size.util';

const KEY = 'tpi.test.page-size';

describe('persisted page size', () => {
  beforeEach(() => {
    localStorage.removeItem(KEY);
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(KEY);
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
  });

  describe('parsePageSize', () => {
    it('parses valid positive numbers and strings', () => {
      expect(parsePageSize(10)).toBe(10);
      expect(parsePageSize('25')).toBe(25);
      expect(parsePageSize('104')).toBe(104);
    });

    it('returns null for negative numbers, zero, floats, or non-numeric strings', () => {
      expect(parsePageSize(0)).toBeNull();
      expect(parsePageSize(-10)).toBeNull();
      expect(parsePageSize(12.5)).toBeNull();
      expect(parsePageSize('abc')).toBeNull();
      expect(parsePageSize('')).toBeNull();
      expect(parsePageSize(null)).toBeNull();
      expect(parsePageSize(undefined)).toBeNull();
    });
  });

  describe('readDefaultPageSize and persistDefaultPageSize', () => {
    it('defaults to 10 when nothing is set', () => {
      expect(readDefaultPageSize()).toBe(DEFAULT_PAGE_SIZE);
      expect(readConfiguredDefaultPageSize()).toBeNull();
    });

    it('persists and retrieves the default page size', () => {
      persistDefaultPageSize(25);
      expect(readDefaultPageSize()).toBe(25);
      expect(readConfiguredDefaultPageSize()).toBe(25);

      persistDefaultPageSize(104);
      expect(readDefaultPageSize()).toBe(104);
    });

    it('ignores invalid values when persisting', () => {
      persistDefaultPageSize(25);
      persistDefaultPageSize(-5);
      expect(readDefaultPageSize()).toBe(25);
    });

    it('falls back to 10 if an invalid value is found in storage', () => {
      localStorage.setItem(DEFAULT_PAGE_SIZE_STORAGE_KEY, 'invalid');
      expect(readDefaultPageSize()).toBe(DEFAULT_PAGE_SIZE);
    });

    it('does not throw when storage write fails', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      });

      expect(() => persistDefaultPageSize(25)).not.toThrow();
    });
  });

  describe('readPersistedPageSize', () => {
    it('uses the fallback on a first visit when no global default is set', () => {
      expect(readPersistedPageSize(KEY, 25)).toBe(25);
      expect(readPersistedPageSize(KEY)).toBe(DEFAULT_PAGE_SIZE);
    });

    it('prefers the global default page size when set even if fallback was given', () => {
      persistDefaultPageSize(50);
      expect(readPersistedPageSize(KEY, 25)).toBe(50);
    });

    it('prefers the screen-specific persisted size over the global default', () => {
      persistDefaultPageSize(50);
      persistPageSize(KEY, 20);
      expect(readPersistedPageSize(KEY, 25)).toBe(20);
    });

    it('falls back to global default when screen-specific value is corrupted', () => {
      persistDefaultPageSize(50);
      localStorage.setItem(KEY, 'corrupted');
      expect(readPersistedPageSize(KEY, 25)).toBe(50);
    });
  });

  describe('persistPageSize', () => {
    it('persists screen-specific size', () => {
      persistPageSize(KEY, 30);
      expect(readPersistedPageSize(KEY)).toBe(30);
    });

    it('does not throw when storage write fails', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      });

      expect(() => persistPageSize(KEY, 30)).not.toThrow();
    });
  });

  describe('buildPageSizeOptions', () => {
    it('returns base options sorted when currentSize is already present', () => {
      const options = buildPageSizeOptions([10, 20, 50], 20);
      expect(options).toEqual([10, 20, 50]);
    });

    it('injects currentSize into options and sorts ascending when missing', () => {
      const options = buildPageSizeOptions([10, 20, 50], 15);
      expect(options).toEqual([10, 15, 20, 50]);
    });

    it('handles custom large page size correctly', () => {
      const options = buildPageSizeOptions(DEFAULT_PAGE_SIZE_OPTIONS, 104);
      expect(options).toEqual([10, 20, 30, 50, 100, 104]);
    });
  });
});
