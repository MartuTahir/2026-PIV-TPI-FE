import { EvidenceFlag } from '../evidence-panel.models';

const SIGNAL_KEYS: Readonly<Record<string, string>> = {
  CHAIN_BREAK: 'chainBreak',
  UNEXPLAINED_GAP: 'unexplainedGap',
  PUSH_WITHOUT_TELEMETRY: 'pushWithoutTelemetry',
  PASTE_BURST_VS_AI: 'pasteBurstVsAi',
  CLOCK_SKEW: 'clockSkew',
  UNEXPLAINED_DIFF_LINES: 'unexplainedDiffLines',
  IMAGE_DIGEST_MISMATCH: 'imageDigestMismatch',
  DEVICE_CHANGED: 'deviceChanged',
  EGRESS_BLOCKED: 'egressBlocked',
};

/** Visual review priority by signal volume, not a misconduct severity or verdict. */
export function evidenceReviewSignalTone(count: number): 'info' | 'warning' | 'danger' {
  if (count > 5) return 'danger';
  return count > 1 ? 'warning' : 'info';
}

export interface EvidenceReviewSignalSummary {
  readonly count: number;
  readonly eventCount: number;
  readonly groups: readonly {
    readonly code: string;
    readonly labelKey: string;
    readonly count: number;
    readonly eventCount: number;
    readonly eventIds: readonly string[];
  }[];
}

/** Counts persisted review signals, never inferring suspicion from ordinary activity. */
export function evidenceReviewSignals(flags: readonly EvidenceFlag[]): EvidenceReviewSignalSummary {
  const grouped = new Map<
    string,
    { code: string; labelKey: string; count: number; ids: Set<string> }
  >();
  const eventIds = new Set<string>();
  for (const flag of flags) {
    const group = grouped.get(flag.code) ?? {
      code: flag.code,
      labelKey: Object.hasOwn(SIGNAL_KEYS, flag.code) ? SIGNAL_KEYS[flag.code] : 'unknown',
      count: 0,
      ids: new Set<string>(),
    };
    group.count++;
    for (const id of flag.evidenceEventIds) {
      group.ids.add(id);
      eventIds.add(id);
    }
    grouped.set(flag.code, group);
  }
  return {
    count: flags.length,
    eventCount: eventIds.size,
    groups: [...grouped.values()].map(group => ({
      code: group.code,
      labelKey: group.labelKey,
      count: group.count,
      eventCount: group.ids.size,
      eventIds: [...group.ids],
    })),
  };
}
