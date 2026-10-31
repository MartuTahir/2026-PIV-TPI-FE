export type ParameterStatus = 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL' | 'SUSPENDED' | 'DEPRECATED';
export type ParameterCategory = 'ECONOMY' | 'EVALUATION' | 'SECURITY' | 'ACADEMIC' | 'OPERATIONS';
export type ParameterOrigin = 'DECLARED' | 'MANUAL';
export type ParameterReadiness = 'READY' | 'PLANNED';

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
  updatedAt?: string;
  sourceTeam?: string;
  dynamic?: boolean;
  origin?: ParameterOrigin;
  readiness?: ParameterReadiness;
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
 * Parameters edited in the system settings screen (`/admin/settings`) instead of the catalog, so
 * the catalog does not list them twice: PAR-26, institutional email domains, and PAR-27, the
 * maximum of trusted devices per user.
 */
export const PARAMETERS_EDITED_IN_SETTINGS: readonly string[] = ['PAR-26', 'PAR-27'];

/**
 * External parameters not seeded by Backoffice, listed as references (RF-CFG-04, Sprint 2). Their
 * values here are front-end defaults, not the stored ones: until the registry holds a key the
 * catalog shows it without a value and does not offer to edit it.
 */
export const EXTERNAL_PARAMETERS: GlobalParameter[] = [
  {
    key: 'PAR-03',
    name: 'Monedas por desafío',
    description: 'Cantidad de monedas otorgadas por completar un desafío',
    value: { mandatory: 100, optional: 50 },
    version: 1,
    status: 'CONFIRMED',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-06',
    name: 'Precio de una vida',
    description: 'Costo en monedas para recuperar una vida en el marketplace',
    value: 300,
    version: 1,
    status: 'CONFIRMED',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-07',
    name: 'Precio de equipamiento',
    description: 'Costo base de ítems de equipamiento y personalización',
    value: { avatarBorder: 150, badgeGlow: 300, titleColor: 500 },
    version: 1,
    status: 'CONFIRMED',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-12',
    name: 'Vidas iniciales y máximo',
    description: 'Cantidad de vidas iniciales y tope máximo permitido',
    // Same keys Backoffice stores since V31: the update sends them back as is.
    value: { initial_lives: 3, max_lives: 3 },
    version: 1,
    status: 'CONFIRMED',
    category: 'ECONOMY',
    sourceTeam: 'Tema 08 (Banco)',
  },
  {
    key: 'PAR-24',
    name: 'Timeout de inactividad de sesión',
    description: 'Minutos de inactividad antes de cerrar la sesión automáticamente',
    value: 30,
    version: 1,
    status: 'CONFIRMED',
    category: 'SECURITY',
    sourceTeam: 'Tema 01 (Usuarios)',
  },
];
