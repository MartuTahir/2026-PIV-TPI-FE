import { agentReason, agentReasonKey, appendAgentMention, mentionsAgent } from './agent.models';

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

  it('finds @agente after an opening sign, parenthesis or quote', () => {
    expect(mentionsAgent('¿@agente qué es una pila?')).toBe(true);
    expect(mentionsAgent('le pregunto (@agente) al final')).toBe(true);
    expect(mentionsAgent('dijo "@agente" y nada más')).toBe(true);
    expect(mentionsAgent('¡@agente!')).toBe(true);
  });

  it('adds the mention at the end of a draft with one space', () => {
    expect(appendAgentMention('')).toBe('@agente ');
    expect(appendAgentMention('Pregunto')).toBe('Pregunto @agente ');
    expect(appendAgentMention('Pregunto ')).toBe('Pregunto @agente ');
  });
});
