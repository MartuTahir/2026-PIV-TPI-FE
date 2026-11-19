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

  describe('toByokRequest with the retention fields', () => {
    const GROQ: ByokModel = {
      deploymentId: 'dep-groq',
      provider: 'api-groq-com',
      modelId: 'llama-3.3-70b',
      displayName: 'llama-3.3-70b',
      tutorEnabled: true,
      codeAgentEnabled: false,
      providerLabel: 'Groq',
      host: 'api.groq.com',
      retentionClass: 'UNKNOWN',
      acceptedForAssistedLevels: false,
      acceptedBy: null,
      acceptedAt: null,
      probeMode: 'MODELS',
    };

    it('sends only what changed, so the rest keeps its value in the backend', () => {
      const edited: ByokModel = { ...GROQ, retentionClass: 'NOT_VISIBLE_TO_OWNER' };

      expect(toByokRequest([edited], [GROQ])).toEqual({
        models: [
          {
            deploymentId: 'dep-groq',
            tutorEnabled: true,
            codeAgentEnabled: false,
            retentionClass: 'NOT_VISIBLE_TO_OWNER',
          },
        ],
      });
    });

    it('sends the acceptance and the probe mode when the admin changes them', () => {
      const edited: ByokModel = {
        ...GROQ,
        acceptedForAssistedLevels: true,
        probeMode: 'CHAT_1_TOKEN',
      };

      const [mark] = toByokRequest([edited], [GROQ]).models;

      expect(mark.acceptedForAssistedLevels).toBe(true);
      expect(mark.probeMode).toBe('CHAT_1_TOKEN');
      expect(Object.keys(mark)).not.toContain('retentionClass');
    });

    it('sends every field the model carries when there is no saved list to compare', () => {
      const [mark] = toByokRequest([GROQ]).models;

      expect(mark).toEqual({
        deploymentId: 'dep-groq',
        tutorEnabled: true,
        codeAgentEnabled: false,
        retentionClass: 'UNKNOWN',
        acceptedForAssistedLevels: false,
        probeMode: 'MODELS',
      });
    });

    it('never sends who accepted nor when: the backend records it', () => {
      const [mark] = toByokRequest([
        { ...GROQ, acceptedBy: 'ana', acceptedAt: '2026-11-16' },
      ]).models;

      expect(Object.keys(mark)).not.toContain('acceptedBy');
      expect(Object.keys(mark)).not.toContain('acceptedAt');
    });
  });
});
