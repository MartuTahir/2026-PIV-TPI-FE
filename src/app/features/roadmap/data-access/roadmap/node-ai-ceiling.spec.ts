import { exceedsCeiling, isSelectableCeiling } from '../../../challenges/types/challenge-settings';
import { ceilingForNodeAi, nodeAiForCeiling } from './node-ai-ceiling';

describe('node AI ceiling mapping', () => {
  it('writes each level as the node fields the backend expects', () => {
    expect(nodeAiForCeiling('SOCRATIC_TUTOR')).toEqual({ aiMode: 'TUTOR', agentLevel: null });
    expect(nodeAiForCeiling('ASSISTED')).toEqual({ aiMode: 'AGENT', agentLevel: 'ASSISTED' });
    expect(nodeAiForCeiling('AGENT')).toEqual({ aiMode: 'AGENT', agentLevel: 'AGENTIC' });
  });

  it('reads stored node fields back as a level, and tolerates anything else', () => {
    expect(ceilingForNodeAi('TUTOR', null)).toBe('SOCRATIC_TUTOR');
    // A level means nothing for the tutor.
    expect(ceilingForNodeAi('TUTOR', 'AGENTIC')).toBe('SOCRATIC_TUTOR');
    expect(ceilingForNodeAi('AGENT', 'ASSISTED')).toBe('ASSISTED');
    expect(ceilingForNodeAi('AGENT', 'AGENTIC')).toBe('AGENT');
    expect(ceilingForNodeAi('AGENT', undefined)).toBeNull();
    expect(ceilingForNodeAi('COPILOT', 'ASSISTED')).toBeNull();
    expect(ceilingForNodeAi(undefined, undefined)).toBeNull();
    expect(ceilingForNodeAi(42, {})).toBeNull();
  });

  it('round-trips every level', () => {
    for (const level of ['SOCRATIC_TUTOR', 'ASSISTED', 'AGENT'] as const) {
      const { aiMode, agentLevel } = nodeAiForCeiling(level);
      expect(ceilingForNodeAi(aiMode, agentLevel)).toBe(level);
    }
  });

  it('knows which level goes further, and which values are pickable levels', () => {
    expect(exceedsCeiling('AGENT', 'ASSISTED')).toBe(true);
    expect(exceedsCeiling('ASSISTED', 'SOCRATIC_TUTOR')).toBe(true);
    expect(exceedsCeiling('ASSISTED', 'ASSISTED')).toBe(false);
    expect(exceedsCeiling('SOCRATIC_TUTOR', 'AGENT')).toBe(false);
    expect(isSelectableCeiling('NONE')).toBe(false);
    expect(isSelectableCeiling(null)).toBe(false);
    expect(isSelectableCeiling('AGENT')).toBe(true);
  });
});
