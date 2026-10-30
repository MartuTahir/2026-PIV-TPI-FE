import {
  addedAgentMention,
  agentReason,
  agentReasonKey,
  appendAgentMention,
  mentionsAgent,
  stripInlineCitations,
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

  it('removes parenthetical inline citations like (ver archivo.pdf) cleanly', () => {
    expect(
      stripInlineCitations(
        'Docker es una plataforma de contenedores (ver TUP_4C_PIV_BE_TEO_U3_Docker.pdf)',
      ),
    ).toBe('Docker es una plataforma de contenedores');
    expect(stripInlineCitations('Docker (ver doc.pdf) es una plataforma.')).toBe(
      'Docker es una plataforma.',
    );
    expect(stripInlineCitations('Docker (ver apunte.pdf, pág. 12). Es modular.')).toBe(
      'Docker. Es modular.',
    );
    expect(stripInlineCitations('(ver guia.pdf) Inicio de texto.')).toBe('Inicio de texto.');
    expect(stripInlineCitations('Sin citas en el texto')).toBe('Sin citas en el texto');
  });

  it('keeps parentheticals that are not file citations and the line breaks of the text', () => {
    expect(stripInlineCitations('Mirá el esquema (ver Figura 3) y seguí.')).toBe(
      'Mirá el esquema (ver Figura 3) y seguí.',
    );
    expect(stripInlineCitations('Paso 1\n\n: detalle (ver guia.pdf)')).toBe('Paso 1\n\n: detalle');
    expect(stripInlineCitations('Ver (ver apunte (v2).pdf) aparte')).toBe(
      'Ver (ver apunte (v2).pdf) aparte',
    );
  });

  it('removes references to the cited documents even without a known file extension', () => {
    const citations = [
      { documentName: 'Apunte Unidad 3', excerpt: 'LIFO' },
      { documentName: 'clase (1).ipynb', pageNumber: 2, excerpt: 'Pila' },
    ];

    expect(stripInlineCitations('Una pila es LIFO (ver Apunte Unidad 3).', citations)).toBe(
      'Una pila es LIFO.',
    );
    expect(stripInlineCitations('Pila (fuente: clase (1).ipynb, pág. 2) y cola.', citations)).toBe(
      'Pila y cola.',
    );
    expect(stripInlineCitations('Ver (ver Otro apunte) aparte', citations)).toBe(
      'Ver (ver Otro apunte) aparte',
    );
  });
});
