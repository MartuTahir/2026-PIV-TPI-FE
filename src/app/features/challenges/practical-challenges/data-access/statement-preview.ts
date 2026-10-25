import { ChallengeType } from './practical-challenges.models';

/**
 * Challenge types whose statement is authored as Markdown: the professor authoring
 * page shows a live preview of it, and the student launch brief renders it instead
 * of showing it as typed. Today only the architecture modeling type, whose statement
 * carries Mermaid diagrams.
 */
export const STATEMENT_PREVIEW_TYPES: readonly ChallengeType[] = [
  ChallengeType.ArchitectureAndMicroservicesModeling,
];

/**
 * Tells whether the statement of a challenge type is authored as Markdown, which
 * shows a live preview to the professor and a rendered statement to the student.
 * @param type challenge type, possibly missing while the challenge is loading
 * @returns whether the type is listed in `STATEMENT_PREVIEW_TYPES`
 */
export const supportsStatementPreview = (type: string | null | undefined): boolean =>
  STATEMENT_PREVIEW_TYPES.some(previewType => previewType === type);
