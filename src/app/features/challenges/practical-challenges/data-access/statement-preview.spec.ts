import { ChallengeType } from './practical-challenges.models';
import { STATEMENT_PREVIEW_TYPES, supportsStatementPreview } from './statement-preview';

describe('statement-preview', () => {
  it('lists the architecture modeling type as the only previewable type today', () => {
    expect(STATEMENT_PREVIEW_TYPES).toEqual([ChallengeType.ArchitectureAndMicroservicesModeling]);
  });

  it('supports the preview for the architecture modeling type', () => {
    expect(supportsStatementPreview('ARCHITECTURE_AND_MICROSERVICES_MODELING')).toBe(true);
  });

  it('does not support the preview for the other challenge types', () => {
    expect(supportsStatementPreview(ChallengeType.AlgorithmsWithAutomaticTests)).toBe(false);
    expect(supportsStatementPreview(ChallengeType.Refactoring)).toBe(false);
    expect(supportsStatementPreview(ChallengeType.TimedHackathon)).toBe(false);
  });

  it('does not support the preview for an unknown, empty or missing type', () => {
    expect(supportsStatementPreview('SOMETHING_ELSE')).toBe(false);
    expect(supportsStatementPreview('')).toBe(false);
    expect(supportsStatementPreview(null)).toBe(false);
    expect(supportsStatementPreview(undefined)).toBe(false);
  });
});
