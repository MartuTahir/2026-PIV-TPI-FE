import {
  ACCESS_DENIED,
  ASSESSMENT_DISABLED,
  EvidencePanelInput,
  normalizeConfidenceCounts,
  resolveEvidencePanelState,
} from './evidence-panel.state';

/**
 * Builds a valid panel input, overridable per test.
 * @param overrides input fields to override
 * @returns the panel input
 */
const validInput = (overrides: Partial<EvidencePanelInput> = {}): EvidencePanelInput => ({
  attemptIdPresent: true,
  summaryStatus: 200,
  summaryPresent: true,
  hasSessions: true,
  hasEvents: true,
  errorType: undefined,
  ...overrides,
});

describe('Evidence panel state', () => {
  it('is loading while the summary has not arrived', () => {
    expect(resolveEvidencePanelState(validInput({ summaryStatus: undefined }))).toBe('loading');
    expect(resolveEvidencePanelState(validInput({ summaryPresent: false }))).toBe('loading');
  });

  it('is not-found when the attempt id is missing', () => {
    expect(resolveEvidencePanelState(validInput({ attemptIdPresent: false }))).toBe('not-found');
  });

  it('is ready with sessions and events', () => {
    expect(resolveEvidencePanelState(validInput())).toBe('ready');
  });

  it('is empty when the attempt has no sessions', () => {
    expect(resolveEvidencePanelState(validInput({ hasSessions: false }))).toBe('empty');
    expect(resolveEvidencePanelState(validInput({ hasEvents: false }))).toBe('empty');
  });

  it('is forbidden on access-denied, by status or slug', () => {
    expect(resolveEvidencePanelState(validInput({ summaryStatus: 403 }))).toBe('forbidden');
    expect(resolveEvidencePanelState(validInput({ errorType: ACCESS_DENIED }))).toBe('forbidden');
  });

  it('is disabled on assessment-disabled', () => {
    expect(resolveEvidencePanelState(validInput({ errorType: ASSESSMENT_DISABLED }))).toBe(
      'disabled',
    );
  });

  it('is not-found on a 404', () => {
    expect(resolveEvidencePanelState(validInput({ summaryStatus: 404 }))).toBe('not-found');
  });

  it('is error on any other failure', () => {
    expect(resolveEvidencePanelState(validInput({ summaryStatus: 500 }))).toBe('error');
    expect(resolveEvidencePanelState(validInput({ summaryStatus: 429 }))).toBe('error');
  });

  it('normalizes the confidence counts to the three labels', () => {
    expect(normalizeConfidenceCounts({ ATTESTED: 3 })).toEqual({
      ATTESTED: 3,
      CORROBORATED: 0,
      CLIENT_REPORTED: 0,
    });
  });
});
