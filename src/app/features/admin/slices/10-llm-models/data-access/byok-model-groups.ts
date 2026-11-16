import { ByokModel } from './byok-models.models';

/** A mark of a group: every key has it, none has it, or the keys disagree. */
export type ByokGroupMark = boolean | 'mixed';

/** The two marks an ADMIN sets per model. */
export type ByokMarkField = 'tutorEnabled' | 'codeAgentEnabled';

/**
 * One model as the ADMIN sees it. llm-service lists a model once per organization key that serves
 * it (one deployment each), and those rows read the same: the screen shows the model once and
 * applies each mark to all of its deployments.
 */
export interface ByokModelGroup {
  /** Stable identity of the model across its deployments. */
  readonly key: string;
  readonly provider: string;
  readonly modelId: string;
  readonly displayName: string;
  /** The deployments (one per key) this row stands for. */
  readonly deploymentIds: readonly string[];
  readonly tutorEnabled: ByokGroupMark;
  readonly codeAgentEnabled: ByokGroupMark;
}

/**
 * @param model a deployment of the list
 * @returns the identity of its model: the provider and the model id
 */
export function byokGroupKey(model: Pick<ByokModel, 'provider' | 'modelId'>): string {
  return JSON.stringify([model.provider, model.modelId]);
}

function markOf(values: readonly boolean[]): ByokGroupMark {
  if (values.every(value => value)) {
    return true;
  }
  return values.some(value => value) ? 'mixed' : false;
}

/**
 * Groups the deployments by model, in the order each model first appears.
 *
 * @param models one row per deployment, as llm-service lists them
 * @returns one row per model, with a mark `mixed` where its deployments disagree
 */
export function groupByokModels(models: readonly ByokModel[]): readonly ByokModelGroup[] {
  const groups = new Map<string, ByokModel[]>();
  for (const model of models) {
    const key = byokGroupKey(model);
    groups.set(key, [...(groups.get(key) ?? []), model]);
  }
  return [...groups.entries()].map(([key, rows]) => ({
    key,
    provider: rows[0].provider,
    modelId: rows[0].modelId,
    displayName: rows[0].displayName,
    deploymentIds: rows.map(row => row.deploymentId),
    tutorEnabled: markOf(rows.map(row => row.tutorEnabled)),
    codeAgentEnabled: markOf(rows.map(row => row.codeAgentEnabled)),
  }));
}

/**
 * Sets one mark on every deployment of a model; the other models and marks stay as they are.
 *
 * @param models one row per deployment
 * @param key the model, as `byokGroupKey` names it
 * @param field which mark
 * @param checked its new value for the whole group
 * @returns the list with the mark applied
 */
export function setByokGroupMark(
  models: readonly ByokModel[],
  key: string,
  field: ByokMarkField,
  checked: boolean,
): readonly ByokModel[] {
  return models.map(model =>
    byokGroupKey(model) === key ? { ...model, [field]: checked } : model,
  );
}
