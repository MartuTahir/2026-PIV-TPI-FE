import { ANTHROPIC_CARD, GROQ_CARD } from '../../09-llm-providers/data-access/llm-provider.fixture';
import {
  choiceRef,
  choicesOf,
  COURSE_FUNCTIONS,
  courseChoicesOf,
  fitsKind,
  FUNCTIONS,
  ModelChoice,
  sameDraft,
  tutorProblem,
} from './function-models.models';

describe('function models', () => {
  const discovered = {
    p1: [
      { modelId: 'llama-3.3-70b-versatile', kind: 'chat' as const },
      { modelId: 'llama-3.1-8b-instant', kind: 'chat' as const },
    ],
  };

  it('theGeneratorIsAChatFunctionOnlyThePlatformAssigns', () => {
    expect(FUNCTIONS.map(fn => fn.key)).toEqual([
      'TUTOR',
      'MODERATOR',
      'EVALUATOR',
      'GENERATOR',
      'EMBEDDING',
    ]);
    expect(FUNCTIONS.find(fn => fn.key === 'GENERATOR')?.kind).toBe('chat');
    expect(COURSE_FUNCTIONS.map(fn => fn.key)).toEqual([
      'TUTOR',
      'MODERATOR',
      'EVALUATOR',
      'EMBEDDING',
    ]);
  });

  it('choicesOf_listsRegisteredModelsAndOnlyTheNewDiscoveredOnes', () => {
    const choices = choicesOf([GROQ_CARD, ANTHROPIC_CARD], discovered, 'platform');

    expect(choices.map(choice => [choice.ref, choice.deploymentId])).toEqual([
      ['p1|llama-3.3-70b-versatile', 'd1'],
      ['p1|meta-llama/llama-guard-4-12b', 'd2'],
      ['p1|llama-3.1-8b-instant', null],
      ['p2|claude-haiku-5-5', 'd3'],
    ]);
    expect(choices[0].providerName).toBe('Groq');
  });

  it('tutorProblem_needsEverySlotAndDistinctProviders', () => {
    const choices = choicesOf([GROQ_CARD, ANTHROPIC_CARD], discovered, 'platform');
    const groq = choiceRef('p1', 'llama-3.3-70b-versatile');
    const groq2 = choiceRef('p1', 'llama-3.1-8b-instant');
    const claude = choiceRef('p2', 'claude-haiku-5-5');

    expect(tutorProblem({ principal: null, backups: [] }, choices)).toBe('missing');
    expect(tutorProblem({ principal: groq, backups: [null] }, choices)).toBe('missing');
    expect(tutorProblem({ principal: groq, backups: [groq2] }, choices)).toBe('sameProvider');
    expect(tutorProblem({ principal: groq, backups: [claude] }, choices)).toBeNull();
  });

  it('fitsKind_letsUnknownKindsThrough', () => {
    const choice = { kind: null } as ModelChoice;
    expect(fitsKind(choice, 'embedding')).toBe(true);
    expect(fitsKind({ ...choice, kind: 'chat' }, 'embedding')).toBe(false);
  });

  it('sameDraft_comparesPrincipalAndBackupsInOrder', () => {
    expect(sameDraft({ principal: 'a', backups: ['b'] }, { principal: 'a', backups: ['b'] })).toBe(
      true,
    );
    expect(sameDraft({ principal: 'a', backups: ['b'] }, { principal: 'a', backups: [] })).toBe(
      false,
    );
    expect(
      sameDraft({ principal: 'a', backups: ['b', 'c'] }, { principal: 'a', backups: ['c', 'b'] }),
    ).toBe(false);
  });

  it('courseChoicesOf_namesThePlatformModelsByTheirKeyAndKnowsTheirKind', () => {
    const choices = courseChoicesOf([], {}, [
      {
        id: 'd7',
        provider: 'openai-compatible',
        modelId: 'nomic-embed-text',
        state: 'ENABLED',
        kind: 'embedding',
        credentialName: 'Groq B',
        credentialScope: 'GLOBAL',
        mine: false,
      },
    ]);

    expect(choices[0].providerName).toBe('Groq B');
    expect(choices[0].kind).toBe('embedding');
  });

  it('courseChoicesOf_putsTheCourseKeysFirstAndThePlatformModelsAfter', () => {
    const courseCard = { ...ANTHROPIC_CARD, id: 'c1', displayName: 'Anthropic del curso' };
    const choices = courseChoicesOf([courseCard], {}, [
      { id: 'd3', provider: 'anthropic', modelId: 'claude-haiku-5-5', state: 'ENABLED' },
      {
        id: 'd1',
        provider: 'openai-compatible',
        modelId: 'llama-3.3-70b-versatile',
        state: 'ENABLED',
      },
    ]);

    expect(choices.map(choice => [choice.origin, choice.modelId, choice.deploymentId])).toEqual([
      ['course', 'claude-haiku-5-5', 'd3'],
      ['platform', 'llama-3.3-70b-versatile', 'd1'],
    ]);
    expect(choices[1].kind).toBeNull();
    expect(choices[1].credentialId).toBe('platform:openai-compatible');
  });

  it('courseChoicesOf_twoPlatformKeysOfTheSameProtocolAreTwoProvidersForTheTutor', () => {
    const choices = courseChoicesOf([], {}, [
      {
        id: 'd1',
        provider: 'openai-compatible',
        modelId: 'llama-3.3-70b-versatile',
        state: 'ENABLED',
        credentialId: 'k-groq',
        credentialName: 'Groq A',
      },
      {
        id: 'd2',
        provider: 'openai-compatible',
        modelId: 'gpt-5-mini',
        state: 'ENABLED',
        credentialId: 'k-openai',
        credentialName: 'OpenAI',
      },
    ]);

    expect(
      tutorProblem({ principal: choices[0].ref, backups: [choices[1].ref] }, choices),
    ).toBeNull();
  });
});
