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
    it('accepts absolute https and http URLs', () => {
      expect(isOpenableMaterialUrl('https://files.example/a?sig=1')).toBe(true);
      // The platform's object storage signs plain http over the tailnet, and a local front
      // rewrites it to its own http://localhost origin
      expect(
        isOpenableMaterialUrl(
          'http://tpi-plataforma.tail767776.ts.net:3900/course/a.pdf?X-Amz-Signature=1',
        ),
      ).toBe(true);
      expect(
        isOpenableMaterialUrl('http://localhost:4300/_s3/course/a.pdf?X-Amz-Signature=1'),
      ).toBe(true);
    });

    it('discards any other scheme, relative paths and empty values', () => {
      for (const url of [
        'ftp://files.example/a',
        'javascript:alert(1)',
        'JavaScript:alert(1)',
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
      expect(openableUrlOf({ ...published, accessUrl: 'http://files.example/a' })).toBe(
        'http://files.example/a',
      );
    });

    it('gives nothing for other statuses, bad schemes or no material', () => {
      expect(openableUrlOf({ ...published, status: 'draft' })).toBeUndefined();
      expect(openableUrlOf({ ...published, accessUrl: 'javascript:alert(1)' })).toBeUndefined();
      expect(openableUrlOf(undefined)).toBeUndefined();
    });
  });
});
