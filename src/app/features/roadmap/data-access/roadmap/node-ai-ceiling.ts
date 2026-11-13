import type { AssessmentAiCeiling } from '../../../challenges/types/challenge-settings';
import { isAgentLevel, isAiMode, type AgentLevel, type AiMode } from './roadmap.models';

/**
 * The AI level a docent picks on the rules card (the exam ceiling) is the single source of truth
 * for how the AI helps. A node still stores it as `ai_mode` + `agent_level`, so this file is the
 * one place that translates between the two vocabularies.
 */

/** The levels a docent can pick, lowest first. `NONE` is the tutor switched off, not a level. */
export type NodeAiCeiling = Exclude<AssessmentAiCeiling, 'NONE'>;

/** Narrows an untrusted value to a pickable {@link NodeAiCeiling}. */
export function isNodeAiCeiling(value: unknown): value is NodeAiCeiling {
  return value === 'SOCRATIC_TUTOR' || value === 'ASSISTED' || value === 'AGENT';
}

/** Order of the levels, to tell whether one goes further than another. */
const CEILING_RANK: Readonly<Record<NodeAiCeiling, number>> = {
  SOCRATIC_TUTOR: 0,
  ASSISTED: 1,
  AGENT: 2,
};

/** Whether `level` allows more than `limit` does. */
export function exceedsCeiling(level: NodeAiCeiling, limit: NodeAiCeiling): boolean {
  return CEILING_RANK[level] > CEILING_RANK[limit];
}

/**
 * The node fields a level is written as: the tutor has no agent level, the other two are the
 * agent at its two levels.
 */
export function nodeAiForCeiling(ceiling: NodeAiCeiling): {
  aiMode: AiMode;
  agentLevel: AgentLevel | null;
} {
  switch (ceiling) {
    case 'SOCRATIC_TUTOR':
      return { aiMode: 'TUTOR', agentLevel: null };
    case 'ASSISTED':
      return { aiMode: 'AGENT', agentLevel: 'ASSISTED' };
    case 'AGENT':
      return { aiMode: 'AGENT', agentLevel: 'AGENTIC' };
  }
}

/**
 * The level a stored node mode reads as, tolerating anything saved before (a draft, an older
 * node): an unknown value or an agent without a level gives `null`, so the page shows it as
 * inherited instead of inventing a choice.
 */
export function ceilingForNodeAi(mode: unknown, level: unknown): NodeAiCeiling | null {
  if (!isAiMode(mode)) return null;
  if (mode === 'TUTOR') return 'SOCRATIC_TUTOR';
  if (!isAgentLevel(level)) return null;
  return level === 'ASSISTED' ? 'ASSISTED' : 'AGENT';
}
