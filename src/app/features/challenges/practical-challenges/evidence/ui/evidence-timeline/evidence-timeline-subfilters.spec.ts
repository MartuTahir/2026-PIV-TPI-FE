import { subfilterTypes, timelineSubfilters } from './evidence-timeline-subfilters';

describe('timeline subfilters', () => {
  const recorded = [
    'AI_REQUEST',
    'AI_RESPONSE',
    'AI_TOOL_CALL',
    'AGENT_EDIT_RESOLVED',
    'PTY_COMMAND',
    'FILE_CHANGED',
    'APP_FOCUS_LOST',
    'SESSION_STARTED',
  ];

  it('splits the tutor into requests, answers, tools and agent edits, only the recorded ones', () => {
    expect(timelineSubfilters('ai', recorded).map(subfilter => subfilter.key)).toEqual([
      'aiRequests',
      'aiResponses',
      'aiTools',
      'agentEdits',
    ]);
  });

  it('offers one subfilter per recorded type of the other category, named after the type', () => {
    const other = timelineSubfilters('other', [...recorded, 'APP_FOCUS_LOST']);

    expect(other.map(subfilter => subfilter.key)).toEqual(['APP_FOCUS_LOST', 'SESSION_STARTED']);
    expect(other.every(subfilter => subfilter.byType)).toBe(true);
  });

  it('selects the union of the types of the chosen subfilters', () => {
    const ai = timelineSubfilters('ai', [...recorded, 'AGENT_EDIT_PROPOSED']);

    expect(subfilterTypes(ai, ['aiRequests', 'aiResponses'])).toEqual([
      'AI_REQUEST',
      'AI_RESPONSE',
    ]);
    expect(subfilterTypes(ai, ['agentEdits'])).toContain('AGENT_EDIT_PROPOSED');
    expect(subfilterTypes(ai, [])).toEqual([]);
  });

  it('keeps the terminal commands apart from their output', () => {
    expect(
      timelineSubfilters('terminal', ['PTY_COMMAND', 'PTY_OUTPUT', 'DEVTOOLS_CONSOLE_COMMAND']).map(
        subfilter => subfilter.key,
      ),
    ).toEqual(['terminalCommands', 'terminalOutput', 'devtoolsConsole']);
  });
});
