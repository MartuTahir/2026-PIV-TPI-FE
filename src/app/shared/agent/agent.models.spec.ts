import {
  addedAgentMention,
  agentReason,
  agentReasonKey,
  appendAgentMention,
  mentionsAgent,
} from './agent.models';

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

  it('does not count a mention glued to a word, a digit, an underscore, an at sign or a dot', () => {
    expect(mentionsAgent('x@agente')).toBe(false);
    expect(mentionsAgent('9@agente')).toBe(false);
    expect(mentionsAgent('a_@agente')).toBe(false);
    expect(mentionsAgent('@@agente')).toBe(false);
    expect(mentionsAgent('.@agente')).toBe(false);
    expect(mentionsAgent('@agente_x')).toBe(false);
    expect(mentionsAgent('@agente1')).toBe(false);
    expect(mentionsAgent('@AGENTES')).toBe(false);
  });

  it('counts a mention next to other signs and in uppercase', () => {
    expect(mentionsAgent('@AGENTE')).toBe(true);
    expect(mentionsAgent('-@agente-')).toBe(true);
    expect(mentionsAgent('**@agente**')).toBe(true);
    expect(mentionsAgent('[@agente]')).toBe(true);
  });

  it('ignores mentions inside fenced code blocks', () => {
    expect(mentionsAgent('```\n@agente\n```')).toBe(false);
    expect(mentionsAgent('~~~js\n@agente\n~~~')).toBe(false);
    expect(mentionsAgent('```\n@agente sin cerrar')).toBe(false);
    expect(mentionsAgent('```\n@agente\n```\nahora sí @agente')).toBe(true);
  });

  it('ignores mentions inside inline code', () => {
    expect(mentionsAgent('escribí `@agente` para llamarlo')).toBe(false);
    expect(mentionsAgent('`código` y @agente')).toBe(true);
  });

  it('does not treat backticks that span a line break as inline code', () => {
    expect(mentionsAgent('`algo\n@agente`')).toBe(true);
    expect(mentionsAgent('`@agente`')).toBe(false);
  });

  it('detects an edit that adds the mention', () => {
    expect(addedAgentMention('sin mención', 'ahora @agente')).toBe(true);
    expect(addedAgentMention('ya @agente', 'sigue @agente')).toBe(false);
    expect(addedAgentMention('sin mención', 'tampoco')).toBe(false);
    expect(addedAgentMention('ya @agente', 'se la saqué')).toBe(false);
    expect(addedAgentMention('sin mención', '`@agente` en código')).toBe(false);
  });

  it('adds the mention at the end of a draft with one space', () => {
    expect(appendAgentMention('')).toBe('@agente ');
    expect(appendAgentMention('Pregunto')).toBe('Pregunto @agente ');
    expect(appendAgentMention('Pregunto ')).toBe('Pregunto @agente ');
  });
});
