import type { Tone } from '@2026-p4-fe/ui';

import type { ReportReason, ReportStatus, ReportTargetType } from './community.models';

/** Decision a moderation modal confirms. */
export type ModerationDecision = 'hide' | 'dismiss' | 'restore';

/**
 * Palette tone of the badge that labels a reason. Each reason keeps a distinct word
 * too, so colour is never the only carrier of the meaning.
 *
 * @param reason Reason of the report.
 * @returns Tone of the badge.
 */
export function reasonTone(reason: ReportReason): Tone {
  switch (reason) {
    case 'OFFENSIVE':
    case 'INAPPROPRIATE':
      return 'danger';
    case 'DUPLICATE':
      return 'secondary';
    case 'SPAM':
      return 'gold';
    default:
      return 'neutral';
  }
}

/**
 * Palette tone of the badge that labels a report status.
 *
 * @param status Status of the report.
 * @returns Tone of the badge.
 */
export function statusTone(status: ReportStatus): Tone {
  switch (status) {
    case 'PENDING':
      return 'gold';
    case 'RESOLVED':
      return 'success';
    default:
      return 'neutral';
  }
}

/**
 * i18n key of a reason label.
 *
 * @param reason Reason of the report.
 * @returns Key under `community.moderation.reason`.
 */
export function reasonLabelKey(reason: ReportReason): string {
  return `community.moderation.reason.${reason.toLowerCase()}`;
}

/**
 * i18n key of a kind of content.
 *
 * @param targetType Kind of the reported content.
 * @returns Key under `community.moderation.kind`.
 */
export function kindLabelKey(targetType: ReportTargetType): string {
  return `community.moderation.kind.${targetType.toLowerCase()}`;
}

/**
 * i18n key of a status label.
 *
 * @param status Status of the report.
 * @returns Key under `community.moderation.status`.
 */
export function statusLabelKey(status: ReportStatus): string {
  return `community.moderation.status.${status.toLowerCase()}`;
}

/**
 * Whether the tray can offer to restore the content behind a report. A hide closes the
 * report as `RESOLVED`, and hiding is the only way this screen resolves one as such, so
 * `RESOLVED` means the content is hidden.
 *
 * @param status Status of the report.
 * @returns True when the row should offer "Restaurar".
 */
export function canRestoreContent(status: ReportStatus): boolean {
  return status === 'RESOLVED';
}
