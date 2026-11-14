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
 * @param raw the list answer: the bare array or llm-service's `{ items }` or `{ models }` envelope
 * @returns the models it carries
 */
export function byokListOf(
  raw:
    | readonly ByokModel[]
    | { readonly items: readonly ByokModel[] }
    | { readonly models: readonly ByokModel[] }
    | Record<string, never>
    | null
    | undefined,
): readonly ByokModel[] {
  if (!raw) {
    return [];
  }
  if (Array.isArray(raw)) return raw as readonly ByokModel[];
  const o = raw as { items?: readonly ByokModel[]; models?: readonly ByokModel[] };
  return o.items ?? o.models ?? [];
}
