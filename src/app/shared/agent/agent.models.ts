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

/** Fenced code blocks (``` or ~~~, closed by the same fence or by the end of the text). */
const FENCED_CODE = /(```|~~~)[\s\S]*?(?:\1|$)/g;

/** Inline code spans between backticks on a single line, like the backend's `INLINE_CODE`. */
const INLINE_CODE = /`[^`\n]*`/g;

/** `@agente` not preceded by a letter, digit, `_`, `@` or `.` and not followed by a letter, digit or `_`. */
const AGENT_MENTION = /(?<![\p{L}\p{N}_@.])@agente(?![\p{L}\p{N}_])/iu;

/**
 * Whether a text mentions the agent as `@agente`, ignoring case. Same rule as the backend's mention
 * detector: the mention is not glued to a word before (`mail@agente`) or after (`@agentes`), and
 * text inside code blocks or inline code does not count.
 */
export function mentionsAgent(text: string): boolean {
  const withoutCode = text.replace(FENCED_CODE, ' ').replace(INLINE_CODE, ' ');
  return AGENT_MENTION.test(withoutCode);
}

/** Whether an edit adds a mention of the agent that the previous text did not have. */
export function addedAgentMention(previous: string, current: string): boolean {
  return mentionsAgent(current) && !mentionsAgent(previous);
}

/** Adds `@agente ` at the end of a draft, with one space before it when the draft needs it. */
export function appendAgentMention(text: string): string {
  const separator = text.length === 0 || /\s$/.test(text) ? '' : ' ';
  return `${text}${separator}@${AGENT_MENTION_NAME} `;
}

/** `(ver archivo.pdf)` / `(see doc.pdf, p. 3)`: only a file name counts, never a plain `(ver Figura 3)`. */
const INLINE_CITATION =
  /[ \t]*\(\s*(?:ver|see)\s+[^()\n]*?\.(?:pdf|docx?|pptx?|xlsx?|md|txt)\b[^()\n]*\)/gi;

/** `(ver Apunte Unidad 3)` / `(fuente: clase.ipynb, pág. 2)` for the documents the answer cites. */
function citedDocumentsPattern(citations: readonly AgentCitation[]): RegExp {
  const names = [...new Set(citations.map(citation => citation.documentName.trim()))]
    .filter(name => name.length > 0)
    .sort((left, right) => right.length - left.length)
    .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`));
  // Matches nothing when the answer cites no document with a name.
  const alternatives = names.length > 0 ? names.join('|') : '(?!)';
  return new RegExp(
    String.raw`[ \t]*\(\s*(?:ver|see|fuente|source)\s*:?\s*(?:${alternatives})[^()\n]*\)`,
    'gi',
  );
}

/**
 * Removes parenthetical inline source references such as `(ver archivo.pdf)` or
 * `(ver apunte.pdf, pág. 3)` from agent answer text so the displayed text remains clean.
 */
export function stripInlineCitations(
  text: string,
  citations: readonly AgentCitation[] = [],
): string {
  return text
    .replace(citedDocumentsPattern(citations), '')
    .replace(INLINE_CITATION, '')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .trim();
}
