import { GenericSelectOption } from '@2026-p4-fe/ui';

/** A piece of code the student reads to answer: part of the statement, never run. */
export interface StatementCode {
  /** Language tag, e.g. `java`; empty when the professor did not pick one. */
  language: string;
  source: string;
}

/** A statement split into what the professor wrote and the code block that closes it. */
export interface SplitStatement {
  text: string;
  code: StatementCode | null;
}

/**
 * The code travels inside the statement as a Markdown fence that closes it, so the backend
 * stores it as part of the text and needs no new field. Only a fence at the very end counts:
 * a ``` written in the middle of the text stays text.
 */
const TRAILING_CODE_BLOCK = /\n*```([\w#+-]*)\n([\s\S]*?)\n```\s*$/;

/** Languages the professor can tag the code with. */
export const STATEMENT_CODE_LANGUAGES: readonly GenericSelectOption[] = [
  { value: 'java', label: 'Java' },
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'sql', label: 'SQL' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'bash', label: 'Bash' },
  { value: '', label: 'Otro' },
];

/**
 * Splits a statement into its text and its closing code block.
 * @param statement the statement as the backend stores it
 * @returns the text, and the code or null when there is none
 */
export function splitStatement(statement: string): SplitStatement {
  const match = TRAILING_CODE_BLOCK.exec(statement);
  if (!match) return { text: statement, code: null };
  return {
    text: statement.slice(0, match.index).trimEnd(),
    code: { language: match[1], source: match[2] },
  };
}

/**
 * Builds the statement the backend stores from the text and the code.
 * @param text what the professor wrote
 * @param code the code block, or null
 * @returns the text, followed by the code fence when the code is not blank
 */
export function joinStatement(text: string, code: StatementCode | null): string {
  const trimmed = text.trim();
  if (!code?.source.trim()) return trimmed;
  return `${trimmed}\n\n\`\`\`${code.language}\n${code.source.replace(/\s+$/, '')}\n\`\`\``;
}

/**
 * The text of a statement without its code, for one-line summaries.
 * @param statement the statement as the backend stores it
 * @returns the text alone
 */
export function statementText(statement: string): string {
  return splitStatement(statement).text;
}
