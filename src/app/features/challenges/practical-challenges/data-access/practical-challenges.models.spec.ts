import {
  CORRECTION_REASON_LABELS,
  ChallengeType,
  CorrectionReason,
  EVALUATION_STATUS_LABELS,
  EVALUATION_VERDICT_LABELS,
  EvaluationStatus,
  EvaluationVerdict,
  PRACTICAL_MODALITY_LABELS,
  SUPPORTED_PRACTICAL_MODALITIES,
  isSupportedModality,
} from './practical-challenges.models';

describe('Practical challenge models', () => {
  it('mirrors every challenge type of the microservice', () => {
    expect(Object.values(ChallengeType) as string[]).toEqual([
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      'REFACTORING',
      'TIMED_HACKATHON',
      'ARCHITECTURE_AND_MICROSERVICES_MODELING',
      'CODE_COMPLETION',
      'BUG_HUNTING',
      'VIRTUAL_PEER_CODE_REVIEW',
    ]);
  });

  it('has an end-user label for every modality', () => {
    for (const modality of Object.values(ChallengeType)) {
      expect(PRACTICAL_MODALITY_LABELS[modality]).toBeTruthy();
    }
  });

  describe('isSupportedModality', () => {
    it('accepts a modality the workspace can host', () => {
      expect(SUPPORTED_PRACTICAL_MODALITIES).toContain(ChallengeType.AlgorithmsWithAutomaticTests);
      expect(isSupportedModality(ChallengeType.AlgorithmsWithAutomaticTests)).toBe(true);
    });

    it('rejects a known modality that is not hostable yet', () => {
      expect(isSupportedModality(ChallengeType.Refactoring)).toBe(false);
    });

    it('rejects unknown or missing values', () => {
      expect(isSupportedModality('SOMETHING_ELSE')).toBe(false);
      expect(isSupportedModality('')).toBe(false);
      expect(isSupportedModality(null)).toBe(false);
      expect(isSupportedModality(undefined)).toBe(false);
    });
  });

  it('mirrors every evaluation status of the microservice', () => {
    expect(Object.values(EvaluationStatus) as string[]).toEqual([
      'PARTIAL_PENDING',
      'COMPLETED',
      'NO_COMPILE',
      'ERROR',
    ]);
  });

  it('has an end-user label for every evaluation status and verdict', () => {
    for (const status of Object.values(EvaluationStatus)) {
      expect(EVALUATION_STATUS_LABELS[status]).toBeTruthy();
    }
    for (const verdict of Object.values(EvaluationVerdict)) {
      expect(EVALUATION_VERDICT_LABELS[verdict]).toBeTruthy();
    }
  });

  it('mirrors every correction reason of the microservice with a label', () => {
    expect(Object.values(CorrectionReason) as string[]).toEqual([
      'STUDENT_NO_COMPILE',
      'ENVIRONMENT_COMPILE_ERROR',
      'STUDENT_JVM_EXIT',
      'ENVIRONMENT_UNEXPECTED_EXIT',
      'RETRY_EXHAUSTED',
    ]);
    for (const reason of Object.values(CorrectionReason)) {
      expect(CORRECTION_REASON_LABELS[reason]).toBeTruthy();
    }
  });
});
