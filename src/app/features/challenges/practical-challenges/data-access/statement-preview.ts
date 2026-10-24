import { ChallengeType } from './practical-challenges.models';

/**
 * Challenge types whose statement is authored as Markdown and benefits from a
 * live preview in the professor authoring page. Today only the architecture
 * modeling type, whose statement carries Mermaid diagrams.
 */
export const STATEMENT_PREVIEW_TYPES: readonly ChallengeType[] = [
  ChallengeType.ArchitectureAndMicroservicesModeling,
];

/**
 * Tells whether the authoring page shows a live statement preview for a
 * challenge type.
 * @param type challenge type, possibly missing while the challenge is loading
 * @returns whether the type is listed in `STATEMENT_PREVIEW_TYPES`
 */
export const supportsStatementPreview = (type: string | null | undefined): boolean =>
  STATEMENT_PREVIEW_TYPES.some(previewType => previewType === type);
