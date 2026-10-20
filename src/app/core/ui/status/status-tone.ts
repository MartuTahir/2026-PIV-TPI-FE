import type { GenericIconName, GenericStatusTone, Tone } from '@2026-p4-fe/ui';

/**
 * Status families shared by every feature. A feature maps its own enum to one family and never
 * picks a color, so the same state looks the same everywhere.
 */
export type StatusFamily = 'done' | 'running' | 'attention' | 'failed' | 'idle';

export interface StatusView {
  /** `GenericBadge` tone. */
  readonly tone: Tone;
  readonly appearance: 'soft' | 'outline';
  /** Icon projected inside the badge, so the state is not told by color alone. */
  readonly icon: GenericIconName | null;
  /** `GenericStatusLabel` tone. */
  readonly labelTone: GenericStatusTone;
}

export const STATUS_VIEW: Readonly<Record<StatusFamily, StatusView>> = {
  done: { tone: 'success', appearance: 'soft', icon: 'check', labelTone: 'success' },
  running: { tone: 'primary', appearance: 'soft', icon: 'clock', labelTone: 'info' },
  attention: { tone: 'gold', appearance: 'soft', icon: 'alert', labelTone: 'warning' },
  failed: { tone: 'danger', appearance: 'soft', icon: 'close', labelTone: 'danger' },
  // The kit has no neutral `GenericStatusLabel` tone yet, so `info` stands in.
  idle: { tone: 'neutral', appearance: 'outline', icon: null, labelTone: 'info' },
};

export function statusView(family: StatusFamily): StatusView {
  return STATUS_VIEW[family];
}
