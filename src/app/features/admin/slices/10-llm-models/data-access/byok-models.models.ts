import { ProbeMode, RetentionClass } from '../../../../../core/models/llm-retention.model';

/** A model the ADMIN may enable for students' own keys (BYOK), by function. */
export interface ByokModel {
  readonly deploymentId: string;
  /** Dynamic id of the provider (`openai`, `api-groq-com`...): never a closed list. */
  readonly provider: string;
  readonly modelId: string;
  readonly displayName: string;
  readonly tutorEnabled: boolean;
  readonly codeAgentEnabled: boolean;
  /** Name of the provider; the screen falls back to the id while it is missing. */
  readonly providerLabel?: string;
  /** Host the student's key is sent to (always the one of the admin's deployment). */
  readonly host?: string;
  readonly retentionClass?: RetentionClass;
  /** The admin accepts the model for the Assisted and Agent levels with a student's key. */
  readonly acceptedForAssistedLevels?: boolean;
  readonly acceptedBy?: string | null;
  readonly acceptedAt?: string | null;
  /** How a student's key is checked: listing the models or a one-token chat. */
  readonly probeMode?: ProbeMode;
}

/** The marks of one model; the optional fields that are not sent keep their saved value. */
export interface ByokModelMark {
  readonly deploymentId: string;
  readonly tutorEnabled: boolean;
  readonly codeAgentEnabled: boolean;
  readonly retentionClass?: RetentionClass;
  readonly acceptedForAssistedLevels?: boolean;
  readonly probeMode?: ProbeMode;
}

/** `PUT /llm/admin/byok-models`: the full set of marks, one entry per model. */
export interface ByokModelsRequest {
  readonly models: readonly ByokModelMark[];
}

/**
 * Builds the save request from the models as they stand on screen. The retention, the acceptance
 * and the probe mode are sent only when the model carries them and, with the saved list at hand,
 * only when they changed: what is not sent keeps its value in the backend.
 *
 * @param models the models with the marks the ADMIN left
 * @param saved the models as the backend last returned them, to send only what changed
 * @returns the request body
 */
export function toByokRequest(
  models: readonly ByokModel[],
  saved: readonly ByokModel[] = [],
): ByokModelsRequest {
  return {
    models: models.map(model => {
      const before = saved.find(item => item.deploymentId === model.deploymentId);
      const changed = <K extends 'retentionClass' | 'acceptedForAssistedLevels' | 'probeMode'>(
        field: K,
      ): Partial<Pick<ByokModel, K>> =>
        model[field] !== undefined && before?.[field] !== model[field]
          ? ({ [field]: model[field] } as Pick<ByokModel, K>)
          : {};
      return {
        deploymentId: model.deploymentId,
        tutorEnabled: model.tutorEnabled,
        codeAgentEnabled: model.codeAgentEnabled,
        ...changed('retentionClass'),
        ...changed('acceptedForAssistedLevels'),
        ...changed('probeMode'),
      };
    }),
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
