import {
  byokGroupKey,
  groupByokModels,
  setByokGroupFields,
  setByokGroupMark,
} from './byok-model-groups';
import { ByokModel } from './byok-models.models';

const deployment = (deploymentId: string, patch: Partial<ByokModel> = {}): ByokModel => ({
  deploymentId,
  provider: 'api-groq-com',
  modelId: 'openai/gpt-oss-120b',
  displayName: 'openai/gpt-oss-120b',
  tutorEnabled: false,
  codeAgentEnabled: false,
  ...patch,
});

describe('groupByokModels', () => {
  it('givenTheSameModelOncePerKey_whenGrouped_thenItIsOneRowThatCoversEveryKey', () => {
    const groups = groupByokModels([
      deployment('d1'),
      deployment('d2'),
      deployment('d3', { modelId: 'llama-3.3-70b', displayName: 'Llama 3.3' }),
      deployment('d4'),
    ]);

    expect(groups.map(group => group.modelId)).toEqual(['openai/gpt-oss-120b', 'llama-3.3-70b']);
    expect(groups[0].deploymentIds).toEqual(['d1', 'd2', 'd4']);
    expect(groups[1].deploymentIds).toEqual(['d3']);
  });

  it('givenTheSameModelIdOnTwoProviders_whenGrouped_thenTheyStayApart', () => {
    const groups = groupByokModels([deployment('d1'), deployment('d2', { provider: 'openai' })]);

    expect(groups.map(group => group.provider)).toEqual(['api-groq-com', 'openai']);
  });

  it('givenDeploymentsThatAgree_whenGrouped_thenTheMarkIsTheirValue', () => {
    const [group] = groupByokModels([
      deployment('d1', { tutorEnabled: true }),
      deployment('d2', { tutorEnabled: true }),
    ]);

    expect(group.tutorEnabled).toBe(true);
    expect(group.codeAgentEnabled).toBe(false);
  });

  it('givenDeploymentsThatDisagree_whenGrouped_thenTheMarkIsMixed', () => {
    const [group] = groupByokModels([deployment('d1', { tutorEnabled: true }), deployment('d2')]);

    expect(group.tutorEnabled).toBe('mixed');
    expect(group.codeAgentEnabled).toBe(false);
  });
});

describe('setByokGroupMark', () => {
  it('givenAGroup_whenAMarkIsSet_thenEveryDeploymentOfItGetsItAndTheRestStay', () => {
    const models = [
      deployment('d1', { tutorEnabled: true }),
      deployment('d2'),
      deployment('d3', { modelId: 'other' }),
    ];

    const next = setByokGroupMark(models, byokGroupKey(models[0]), 'codeAgentEnabled', true);

    expect(next.map(model => model.codeAgentEnabled)).toEqual([true, true, false]);
    expect(next.map(model => model.tutorEnabled)).toEqual([true, false, false]);
  });

  it('givenAMixedGroup_whenTheMarkIsSet_thenTheDeploymentsAgreeAgain', () => {
    const models = [deployment('d1', { tutorEnabled: true }), deployment('d2')];

    const next = setByokGroupMark(models, byokGroupKey(models[0]), 'tutorEnabled', false);

    expect(groupByokModels(next)[0].tutorEnabled).toBe(false);
  });
});

describe('the other settings of a group', () => {
  it('givenKeysWithTheSameSettings_whenGrouped_thenNothingIsMixed', () => {
    const [group] = groupByokModels([
      deployment('d1', { retentionClass: 'UNKNOWN', probeMode: 'MODELS' }),
      deployment('d2', { retentionClass: 'UNKNOWN', probeMode: 'MODELS' }),
    ]);

    expect(group.mixed).toEqual([]);
    expect(group.model.retentionClass).toBe('UNKNOWN');
  });

  it('givenKeysThatDisagreeOnRetentionAndTutor_whenGrouped_thenBothAreMixedAndTheMarkShowsOff', () => {
    const [group] = groupByokModels([
      deployment('d1', { tutorEnabled: true, retentionClass: 'UNKNOWN' }),
      deployment('d2', { retentionClass: 'FORCED_NO_STORE' }),
    ]);

    expect(group.mixed).toEqual(['tutorEnabled', 'retentionClass']);
    expect(group.model.tutorEnabled).toBe(false);
  });

  it('givenAGroup_whenItsSettingsChange_thenEveryKeyOfItGetsThemAndTheRestStay', () => {
    const models = [
      deployment('d1', { probeMode: 'MODELS' }),
      deployment('d2', { probeMode: 'MODELS', acceptedForAssistedLevels: false }),
      deployment('d3', { modelId: 'other', probeMode: 'MODELS' }),
    ];

    const next = setByokGroupFields(models, byokGroupKey(models[0]), {
      probeMode: 'CHAT_1_TOKEN',
      acceptedForAssistedLevels: true,
    });

    expect(next.map(model => model.probeMode)).toEqual(['CHAT_1_TOKEN', 'CHAT_1_TOKEN', 'MODELS']);
    expect(next.map(model => model.acceptedForAssistedLevels)).toEqual([true, true, undefined]);
    expect(groupByokModels(next)[0].mixed).toEqual([]);
  });
});
