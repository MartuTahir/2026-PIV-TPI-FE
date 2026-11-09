import { EvidenceFlag } from '../evidence-panel.models';
import { evidenceFlagReasons, evidenceFlagReasonsOf } from './evidence-flag-reasons';

const flag = (code: string, ids: string[], detail: unknown = null): EvidenceFlag => ({
  code,
  severity: 'WARN',
  evidenceEventIds: ids,
  detail,
});

describe('evidenceFlagReasons', () => {
  it('uses the sentence with the numbers when the backend sent them', () => {
    const [reason] = evidenceFlagReasons([
      flag('EXTERNAL_PASTE', ['e1'], { chars: 56836, file: 'frontend/index.html' }),
    ]);
    expect(reason.factsKey).toBe('evidencePanel.charts.reviewSignals.facts.externalPaste');
    expect(reason.params).toEqual({ chars: 56836, file: 'frontend/index.html' });
    expect(reason.category).toBe('REVIEW_SIGNAL');
  });

  it('falls back to the general reason when there are no numbers', () => {
    const [reason] = evidenceFlagReasons([flag('EXTERNAL_PASTE', ['e1'])]);
    expect(reason.factsKey).toBeNull();
    expect(reason.whyKey).toBe('evidencePanel.charts.reviewSignals.explain.externalPaste.why');
  });

  it('keeps the flags that point at one event', () => {
    const flags = [flag('EXTERNAL_PASTE', ['e1']), flag('LARGE_INSERTION', ['e2'])];
    expect(evidenceFlagReasonsOf(flags, 'e2').map(reason => reason.code)).toEqual([
      'LARGE_INSERTION',
    ]);
    expect(evidenceFlagReasonsOf(flags, 'e3')).toEqual([]);
  });
});

describe('evidenceFlagReasons for AI signals', () => {
  it('names the signals of the AI phases', () => {
    const reasons = evidenceFlagReasons([
      flag('AGENT_REVERT_THEN_PASTE', ['e1']),
      flag('SHARED_PROMPT', ['e2']),
    ]);
    expect(reasons.map(reason => reason.verbatimTitle)).toEqual([null, null]);
    expect(reasons[0].titleKey).toBe(
      'evidencePanel.charts.reviewSignals.types.agentRevertThenPaste',
    );
  });

  it('keeps the code of a signal it does not know to show it verbatim', () => {
    const [reason] = evidenceFlagReasons([flag('SOME_FUTURE_FLAG', ['e1'])]);
    expect(reason.verbatimTitle).toBe('SOME_FUTURE_FLAG');
    expect(reason.category).toBe('REVIEW_SIGNAL');
  });
});
