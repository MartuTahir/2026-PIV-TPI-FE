import { ByokModel, byokListOf, toByokRequest } from './byok-models.models';

const SAMPLE_MODEL: ByokModel = {
  deploymentId: 'dep-1',
  provider: 'openai',
  modelId: 'gpt-4o',
  displayName: 'GPT-4o',
  tutorEnabled: true,
  codeAgentEnabled: false,
};

describe('byok-models models', () => {
  describe('byokListOf', () => {
    it('returns empty array when input is null or undefined', () => {
      expect(byokListOf(null)).toEqual([]);
      expect(byokListOf(undefined)).toEqual([]);
    });

    it('returns the same array when input is an array', () => {
      expect(byokListOf([])).toEqual([]);
      expect(byokListOf([SAMPLE_MODEL])).toEqual([SAMPLE_MODEL]);
    });

    it('unwraps models from the { items } envelope', () => {
      expect(byokListOf({ items: [] })).toEqual([]);
      expect(byokListOf({ items: [SAMPLE_MODEL] })).toEqual([SAMPLE_MODEL]);
    });

    it('unwraps models from the { models } envelope', () => {
      expect(byokListOf({ models: [] })).toEqual([]);
      expect(byokListOf({ models: [SAMPLE_MODEL] })).toEqual([SAMPLE_MODEL]);
    });

    it('returns empty array when given an empty object', () => {
      expect(byokListOf({})).toEqual([]);
    });

    it('prefers items over models when both are present', () => {
      const otherModel: ByokModel = { ...SAMPLE_MODEL, deploymentId: 'dep-2' };
      expect(byokListOf({ items: [SAMPLE_MODEL], models: [otherModel] })).toEqual([SAMPLE_MODEL]);
    });
  });

  describe('toByokRequest', () => {
    it('maps byok models to request payload with deploymentId and marks', () => {
      expect(toByokRequest([SAMPLE_MODEL])).toEqual({
        models: [
          {
            deploymentId: 'dep-1',
            tutorEnabled: true,
            codeAgentEnabled: false,
          },
        ],
      });
    });
  });
});
