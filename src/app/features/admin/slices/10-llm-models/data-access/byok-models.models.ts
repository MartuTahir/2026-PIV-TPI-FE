/** A model the ADMIN may enable for students' own keys (BYOK), by function. */
export interface ByokModel {
  readonly deploymentId: string;
  readonly provider: string;
  readonly modelId: string;
  readonly displayName: string;
  readonly tutorEnabled: boolean;
  readonly codeAgentEnabled: boolean;
}

/** `PUT /llm/admin/byok-models`: the full set of marks, one entry per model. */
export interface ByokModelsRequest {
  readonly models: readonly {
    readonly deploymentId: string;
    readonly tutorEnabled: boolean;
    readonly codeAgentEnabled: boolean;
  }[];
}

/**
 * Builds the save request from the models as they stand on screen.
 *
 * @param models the models with the marks the ADMIN left
 * @returns the request body
 */
export function toByokRequest(models: readonly ByokModel[]): ByokModelsRequest {
  return {
    models: models.map(({ deploymentId, tutorEnabled, codeAgentEnabled }) => ({
      deploymentId,
      tutorEnabled,
      codeAgentEnabled,
    })),
  };
}

/**
 * @param raw the list answer: the bare array or llm-service's `{ items }` envelope
 * @returns the models it carries
 */
export function byokListOf(
  raw: readonly ByokModel[] | { readonly items: readonly ByokModel[] } | null | undefined,
): readonly ByokModel[] {
  if (!raw) {
    return [];
  }
  return Array.isArray(raw) ? raw : (raw as { items: readonly ByokModel[] }).items;
}
