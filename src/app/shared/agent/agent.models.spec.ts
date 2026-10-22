import { agentReason, agentReasonKey, mentionsAgent } from './agent.models';

describe('agent models', () => {
  it('keeps the reasons it knows and calls any other a failure', () => {
    expect(agentReason('QUOTA_EXCEEDED')).toBe('QUOTA_EXCEEDED');
    expect(agentReason('TIMEOUT')).toBe('TIMEOUT');
    expect(agentReason('SOMETHING_NEW')).toBe('FAILED');
    expect(agentReason(null)).toBe('FAILED');
    expect(agentReasonKey('BLOCKED')).toBe('agent.unavailable.BLOCKED');
  });

  it('finds @agente as a whole word, in any case', () => {
    expect(mentionsAgent('@agente ¿qué es una pila?')).toBe(true);
    expect(mentionsAgent('hola @Agente, ayudame')).toBe(true);
    expect(mentionsAgent('pregunto al @agente.')).toBe(true);
    expect(mentionsAgent('escribí a @agentes')).toBe(false);
    expect(mentionsAgent('mail@agente.com')).toBe(false);
    expect(mentionsAgent('sin mención')).toBe(false);
  });
});
