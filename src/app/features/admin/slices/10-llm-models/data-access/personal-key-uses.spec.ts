import { ModelChoice } from './function-models.models';
import {
  admitsPersonalModel,
  FUNCTION_OF_USE,
  noPersonalModelsKey,
  PERSONAL_KEY_USES,
} from './personal-key-uses';

const choice = (patch: Partial<ModelChoice> = {}): ModelChoice => ({
  ref: 'k1|m1',
  credentialId: 'k1',
  providerName: 'Mi Groq',
  modelId: 'm1',
  kind: 'chat',
  deploymentId: null,
  origin: 'course',
  recommendedFor: [],
  ...patch,
});

describe('personal key uses', () => {
  it('listsEveryUseOnce', () => {
    expect(new Set<string>(PERSONAL_KEY_USES)).toEqual(new Set(Object.keys(FUNCTION_OF_USE)));
    expect(PERSONAL_KEY_USES.length).toBe(8);
  });

  it('admitsOnlyTheRecommendedModelsWhereThereIsARecommendation', () => {
    const recommended = choice({ recommendedFor: ['TUTOR'] });

    expect(admitsPersonalModel('tutor', recommended, null)).toBe(true);
    expect(admitsPersonalModel('tutor', choice(), null)).toBe(false);
    expect(admitsPersonalModel('generator', recommended, null)).toBe(false);
    expect(admitsPersonalModel('moderator', choice(), null)).toBe(false);
  });

  it('admitsAnyChatModelWhereNothingIsRecommended', () => {
    for (const use of ['authoring', 'practical_grader', 'open_answer_grader', 'agent'] as const) {
      expect(admitsPersonalModel(use, choice(), null)).toBe(true);
    }
  });

  it('admitsToTheEvaluatorOnlyTheCalibratedModel', () => {
    expect(admitsPersonalModel('evaluator', choice(), 'm1')).toBe(true);
    expect(admitsPersonalModel('evaluator', choice({ modelId: 'other' }), 'm1')).toBe(false);
    expect(admitsPersonalModel('evaluator', choice(), null)).toBe(false);
  });

  it('saysWhyThereAreNoModelsPerKindOfUse', () => {
    expect(noPersonalModelsKey('tutor')).toBe('courses.aiSettings.personal.noRecommendedModels');
    expect(noPersonalModelsKey('evaluator')).toBe('courses.aiSettings.personal.noSameModel');
    expect(noPersonalModelsKey('agent')).toBe('courses.aiSettings.personal.noModels');
  });
});
