export type ParameterStatus = 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL' | 'SUSPENDED' | 'DEPRECATED';
export type ParameterCategory = 'ECONOMY' | 'EVALUATION' | 'SECURITY' | 'ACADEMIC' | 'OPERATIONS';
export type ParameterOrigin = 'DECLARED' | 'MANUAL';
export type ParameterReadiness = 'READY' | 'PLANNED';
export type ParameterScope = 'PLATFORM' | 'ORGANIZATION';
export type ParameterClassification = 'COURSE' | 'SYSTEM';

/**
 * A global parameter as returned by `GET /api/backoffice/parameters`
 * (backend: ParameterResponseDto). Only `key`, `value` and `version` are
 * always present; the descriptive metadata may be missing.
 */
export interface GlobalParameter {
  key: string;
  name?: string;
  description?: string;
  value: unknown;
  version: number;
  status: ParameterStatus;
  valueType?: string;
  consumers?: string[];
  category?: ParameterCategory;
  parameterType?: ParameterClassification;
  updatedAt?: string;
  sourceTeam?: string;
  dynamic?: boolean;
  origin?: ParameterOrigin;
  readiness?: ParameterReadiness;
  scope?: ParameterScope;
  drift?: boolean;
  ownerMicroservice?: string;
}

/**
 * A dynamic parameter is one created after the platform catalog: its key is neither a `PAR-` nor
 * a `SYS-` key (those prefixes are reserved). Backoffice does not send this flag yet, so the
 * screen deduces it from the key.
 */
export function isDynamicParameterKey(key: string | null | undefined): boolean {
  if (typeof key !== 'string') {
    return false;
  }
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return !trimmed.startsWith('PAR-') && !trimmed.startsWith('SYS-');
}

/**
 * Name a person reads for a parameter: the one its catalog declares (a micro's `name`, e.g.
 * "Tope de monedas por ajuste"), else its key. Texts, titles and toasts use it, never the key.
 */
export function parameterDisplayName(param: { key: string; name?: string | null }): string {
  const name = param.name?.trim() ?? '';
  return name !== '' ? name : param.key;
}

/**
 * Code shown beside a parameter's name: its `PAR-`/`SYS-` code. A dynamic key
 * (`t08.coin_grants.max_amount`) is the technical id of the micro that declared it, so it is not
 * shown as a code; the screens show it apart, as its "technical key", and in the edit form.
 */
export function parameterCode(key: string): string {
  const trimmed = key.trim();
  return isDynamicParameterKey(trimmed) ? '' : trimmed;
}
