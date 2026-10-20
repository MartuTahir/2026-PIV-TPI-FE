import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';

import {
  canRestoreContent,
  formatCommunityDate,
  kindLabelKey,
  reasonLabelKey,
  reasonTone,
  statusLabelKey,
  statusTone,
} from './community.view';
import type { ReportReason, ReportStatus, ReportTargetType } from './community.models';

// `formatCommunityDate` delegates to `formatDate`, which needs the locale data the app
// registers in `provideI18n()`; outside a TestBed the spec registers it itself.
registerLocaleData(localeEsAr, 'es-AR');

describe('community.view', () => {
  describe('reasonTone', () => {
    it('gives every reason a distinct tone, so colour is never the only carrier', () => {
      const tones = (
        ['SPAM', 'OFFENSIVE', 'DUPLICATE', 'INAPPROPRIATE', 'OTHER'] as ReportReason[]
      ).map(reasonTone);

      expect(tones).toEqual(['gold', 'danger', 'secondary', 'danger', 'neutral']);
    });
  });

  describe('statusTone', () => {
    it('marks a pending report as waiting and a resolved one as done', () => {
      expect(statusTone('PENDING')).toBe('gold');
      expect(statusTone('RESOLVED')).toBe('success');
      expect(statusTone('DISMISSED')).toBe('neutral');
    });
  });

  describe('label keys', () => {
    it('lowercases the wire value into the i18n key', () => {
      expect(reasonLabelKey('INAPPROPRIATE')).toBe('community.moderation.reason.inappropriate');
      expect(kindLabelKey('COMMENT')).toBe('community.moderation.kind.comment');
      expect(statusLabelKey('DISMISSED')).toBe('community.moderation.status.dismissed');
    });

    it('covers every value of each union', () => {
      const reasons: ReportReason[] = ['SPAM', 'OFFENSIVE', 'DUPLICATE', 'INAPPROPRIATE', 'OTHER'];
      const kinds: ReportTargetType[] = ['POST', 'ANSWER', 'COMMENT'];
      const statuses: ReportStatus[] = ['PENDING', 'RESOLVED', 'DISMISSED'];

      expect(reasons.map(reasonLabelKey)).toEqual([
        'community.moderation.reason.spam',
        'community.moderation.reason.offensive',
        'community.moderation.reason.duplicate',
        'community.moderation.reason.inappropriate',
        'community.moderation.reason.other',
      ]);
      expect(kinds.map(kindLabelKey)).toEqual([
        'community.moderation.kind.post',
        'community.moderation.kind.answer',
        'community.moderation.kind.comment',
      ]);
      expect(statuses.map(statusLabelKey)).toEqual([
        'community.moderation.status.pending',
        'community.moderation.status.resolved',
        'community.moderation.status.dismissed',
      ]);
    });
  });

  describe('canRestoreContent', () => {
    it('offers restore only for a resolved report, which is how a hide closes one', () => {
      expect(canRestoreContent('RESOLVED')).toBe(true);
      expect(canRestoreContent('PENDING')).toBe(false);
      expect(canRestoreContent('DISMISSED')).toBe(false);
    });
  });

  describe('formatCommunityDate', () => {
    it('formats the instant with the locale of the active language', () => {
      expect(formatCommunityDate('2026-10-19T14:05:00Z', 'es-AR')).toMatch(
        /\d{2}\/\d{2} \d{2}:\d{2}/,
      );
    });

    it('shows nothing when the backend did not send a timestamp', () => {
      expect(formatCommunityDate(null, 'es-AR')).toBe('');
      expect(formatCommunityDate('', 'es-AR')).toBe('');
    });
  });
});
