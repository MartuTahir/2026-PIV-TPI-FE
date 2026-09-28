export type ParameterStatus = 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL' | 'SUSPENDED';
export type ParameterCategory = 'ECONOMY' | 'EVALUATION' | 'SECURITY' | 'ACADEMIC' | 'OPERATIONS';

/**
 * A global parameter as returned by `GET /api/administration/parameters`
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
}

/**
 * The 6 external and suspended parameters, shown as static reference only
 * (RF-CFG-04, MVP plan Sprint 1). They are never stored nor edited in the
 * Backoffice database. Their value lives in the owning team's service, so
 * it is left `null` instead of guessing it here.
 */
export const EXTERNAL_PARAMETERS: GlobalParameter[] = [
  {
    key: 'PAR-03',
    name: 'Monedas por desafío',
    description: 'Cantidad de monedas otorgadas por completar un desafío',
    value: null,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-06',
    name: 'Precio de una vida',
    description: 'Costo en monedas para recuperar una vida en el marketplace',
    value: null,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-07',
    name: 'Precio de equipamiento',
    description: 'Costo base de ítems de equipamiento y personalización',
    value: null,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-12',
    name: 'Vidas iniciales y máximo',
    description: 'Cantidad de vidas iniciales y tope máximo permitido',
    value: null,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 08 (Banco)',
  },
  {
    key: 'PAR-21',
    name: 'Límite de apelaciones consecutivas',
    description: 'Máximo de apelaciones permitidas por alumno en una ventana',
    value: null,
    version: 1,
    status: 'SUSPENDED',
    category: 'EVALUATION',
    sourceTeam: 'Tema 05 (Prácticos - Suspendido)',
  },
  {
    key: 'PAR-24',
    name: 'Timeout de inactividad de sesión',
    description: 'Minutos de inactividad antes de cerrar la sesión automáticamente',
    value: null,
    version: 1,
    status: 'EXTERNAL',
    category: 'SECURITY',
    sourceTeam: 'Tema 01 (Usuarios)',
  },
];
