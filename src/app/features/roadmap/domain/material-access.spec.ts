import { describe, expect, it } from 'vitest';

import type { NodeMaterial } from '../data-access/roadmap/roadmap.models';
import {
  MATERIAL_URL_EXPIRY_MARGIN_MS,
  isMaterialUrlExpired,
  isOpenableMaterialUrl,
  openableUrlOf,
} from './material-access';

describe('material-access', () => {
  const NOW = Date.parse('2026-06-01T12:00:00Z');

  describe('isMaterialUrlExpired', () => {
    it('is expired when the instant already passed', () => {
      expect(isMaterialUrlExpired('2026-06-01T11:59:59Z', NOW)).toBe(true);
    });

    it('is expired when it expires in less than the margin', () => {
      expect(isMaterialUrlExpired(new Date(NOW + 29_999).toISOString(), NOW)).toBe(true);
    });

    it('is still valid at exactly the margin and beyond', () => {
      const atMargin = new Date(NOW + MATERIAL_URL_EXPIRY_MARGIN_MS).toISOString();

      expect(isMaterialUrlExpired(atMargin, NOW)).toBe(false);
      expect(isMaterialUrlExpired('2026-06-01T13:00:00Z', NOW)).toBe(false);
    });

    it('honors a custom margin', () => {
      expect(isMaterialUrlExpired(new Date(NOW + 60_000).toISOString(), NOW, 120_000)).toBe(true);
    });

    it('does not treat a missing or unparsable expiry as expired', () => {
      expect(isMaterialUrlExpired(undefined, NOW)).toBe(false);
      expect(isMaterialUrlExpired('not a date', NOW)).toBe(false);
    });
  });

  describe('isOpenableMaterialUrl', () => {
    it('accepts https only', () => {
      expect(isOpenableMaterialUrl('https://files.example/a?sig=1')).toBe(true);
      for (const url of [
        'http://files.example/a',
        'javascript:alert(1)',
        'data:text/html,<p>x</p>',
        '/mock/materials/1',
        'not a url',
        '',
        undefined,
      ]) {
        expect(isOpenableMaterialUrl(url)).toBe(false);
      }
    });
  });

  describe('openableUrlOf', () => {
    const published: NodeMaterial = {
      contentId: 'c-1',
      status: 'published',
      accessUrl: 'https://files.example/a',
    };

    it('gives the URL of a published material', () => {
      expect(openableUrlOf(published)).toBe('https://files.example/a');
    });

    it('gives nothing for other statuses, bad schemes or no material', () => {
      expect(openableUrlOf({ ...published, status: 'draft' })).toBeUndefined();
      expect(openableUrlOf({ ...published, accessUrl: 'http://files.example/a' })).toBeUndefined();
      expect(openableUrlOf(undefined)).toBeUndefined();
    });
  });
});
