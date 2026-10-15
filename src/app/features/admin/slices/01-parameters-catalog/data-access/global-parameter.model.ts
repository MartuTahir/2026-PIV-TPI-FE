export type ParameterStatus = 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL' | 'SUSPENDED';
export type ParameterCategory = 'ECONOMY' | 'EVALUATION' | 'SECURITY' | 'ACADEMIC' | 'OPERATIONS';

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
}

/**
 * The 6 external and suspended parameters, shown as static reference only
 * Parameters completed with default references (RF-CFG-04, Sprint 2).
 * All 24 parameters are enabled and editable in the unified catalog.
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
    key: 'PAR-21',
    name: 'Límite de apelaciones consecutivas',
    description: 'Máximo de apelaciones permitidas por alumno en una ventana',
    value: 3,
    version: 1,
    status: 'CONFIRMED',
    category: 'EVALUATION',
    sourceTeam: 'Tema 05 (Prácticos)',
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
