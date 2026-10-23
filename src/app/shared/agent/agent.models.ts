/**
 * The course @agente (llm-service): it answers mentions in the course channel and in the forums
 * using only the course material, and cites its sources.
 */

/** Word that mentions the agent in a message: `@agente`. */
export const AGENT_MENTION_NAME = 'agente';

/** Reserved candidate id of the agent in the mention suggestions; never sent as a person. */
export const AGENT_CANDIDATE_ID = 'agent';

/** Role of the agent as a mention candidate and as a message author. */
export const AGENT_ROLE = 'AGENT';

/** One source the agent cites. */
export interface AgentCitation {
  readonly documentId?: string | null;
  readonly documentName: string;
  readonly pageNumber?: number | null;
  readonly chunkIndex?: number | null;
  readonly excerpt: string;
}

/** Why the agent did not answer, as llm-service reports it. */
export type AgentUnavailableReason =
  'BLOCKED' | 'DISCARDED' | 'QUOTA_EXCEEDED' | 'LOOP_SUSPECTED' | 'FAILED' | 'TIMEOUT';

const REASONS: readonly AgentUnavailableReason[] = [
  'BLOCKED',
  'DISCARDED',
  'QUOTA_EXCEEDED',
  'LOOP_SUSPECTED',
  'FAILED',
  'TIMEOUT',
];

/** A reason the screen knows, or `FAILED` for anything else. */
export function agentReason(value: string | null | undefined): AgentUnavailableReason {
  return REASONS.find(reason => reason === value) ?? 'FAILED';
}

/** i18n key explaining a reason to the person who asked. */
export function agentReasonKey(reason: AgentUnavailableReason): string {
  return `agent.unavailable.${reason}`;
}

/**
 * Whether a text mentions the agent as `@agente`, ignoring case. The mention may follow an opening
 * sign, parenthesis or quote (`¿@agente`, `(@agente)`, `"@agente"`), but not a word (`mail@agente`).
 */
export function mentionsAgent(text: string): boolean {
  return /(^|[\s¿¡("'«])@agente(?=$|[\s.,;:!?)"'»])/iu.test(text);
}

/** Adds `@agente ` at the end of a draft, with one space before it when the draft needs it. */
export function appendAgentMention(text: string): string {
  const separator = text.length === 0 || /\s$/.test(text) ? '' : ' ';
  return `${text}${separator}@${AGENT_MENTION_NAME} `;
}
