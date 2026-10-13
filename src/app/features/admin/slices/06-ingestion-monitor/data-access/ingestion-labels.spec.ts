import { eventLabel, sourceLabel } from './ingestion-labels';

describe('ingestion-labels', () => {
  it('sourceLabel_knownTeam_returnsTheSpanishName', () => {
    expect(sourceLabel('T03')).toBe('Desafíos');
  });

  it('sourceLabel_unknownTeam_keepsTheCode', () => {
    expect(sourceLabel('T99')).toBe('T99');
  });

  it('eventLabel_knownType_returnsTheSpanishName', () => {
    expect(eventLabel('CHALLENGE_COMPLETED')).toBe('Desafío completado');
  });

  it('eventLabel_unknownType_keepsTheRawCode', () => {
    expect(eventLabel('V2_EVENT__NEW')).toBe('V2_EVENT__NEW');
  });

  it('labels_codeNamedLikeAPrototypeMember_keepTheCode', () => {
    expect(eventLabel('toString')).toBe('toString');
    expect(sourceLabel('constructor')).toBe('constructor');
  });

  it('sourceLabel_T07_usesTheNameTheReportBuilderUsesToo', () => {
    expect(sourceLabel('T07')).toBe('Evaluación con IA');
  });
});
