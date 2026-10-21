import { EvidenceFlag } from '../evidence-panel.models';
import { evidenceReviewSignals, evidenceReviewSignalTone } from './evidence-review-signals';

describe('evidenceReviewSignals', () => {
  it('uses neutral information up to one signal, warning from two and danger above five', () => {
    for (const count of [0, 1]) expect(evidenceReviewSignalTone(count)).toBe('info');
    for (const count of [2, 3, 5]) expect(evidenceReviewSignalTone(count)).toBe('warning');
    for (const count of [6, 10, 100]) expect(evidenceReviewSignalTone(count)).toBe('danger');
  });
  const flag = (code: string, evidenceEventIds: string[]): EvidenceFlag => ({
    code,
    severity: 'REVIEW',
    evidenceEventIds,
    detail: null,
  });

  it('counts signals by type and deduplicates events within and across types', () => {
    const result = evidenceReviewSignals([
      flag('PASTE_BURST_VS_AI', ['a', 'b', 'a']),
      flag('PASTE_BURST_VS_AI', ['b', 'c']),
      flag('CLOCK_SKEW', ['c']),
      flag('UNEXPLAINED_GAP', []),
    ]);
    expect(result.count).toBe(4);
    expect(result.eventCount).toBe(3);
    expect(result.groups).toEqual([
      {
        code: 'PASTE_BURST_VS_AI',
        labelKey: 'pasteBurstVsAi',
        count: 2,
        eventCount: 3,
        eventIds: ['a', 'b', 'c'],
      },
      { code: 'CLOCK_SKEW', labelKey: 'clockSkew', count: 1, eventCount: 1, eventIds: ['c'] },
      {
        code: 'UNEXPLAINED_GAP',
        labelKey: 'unexplainedGap',
        count: 1,
        eventCount: 0,
        eventIds: [],
      },
    ]);
  });

  it('does not invent suspicion and gives unknown signals a human fallback', () => {
    expect(evidenceReviewSignals([])).toEqual({ count: 0, eventCount: 0, groups: [] });
    expect(evidenceReviewSignals([flag('FUTURE_SIGNAL', [])]).groups[0].labelKey).toBe('unknown');
  });
});
