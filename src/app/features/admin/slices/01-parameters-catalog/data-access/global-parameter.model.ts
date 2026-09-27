export type ParameterStatus = 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL' | 'SUSPENDED';
export type ParameterCategory = 'ECONOMY' | 'EVALUATION' | 'SECURITY' | 'ACADEMIC' | 'OPERATIONS';

export interface GlobalParameter {
  key: string;
  name: string;
  description: string;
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
 * 6 Parámetros externos y suspendidos de solo referencia estática (RF-CFG-04 / Plan MVP Sprint 1).
 * Nunca se persisten ni editan en la base de datos del Backoffice.
 */
export const EXTERNAL_PARAMETERS: GlobalParameter[] = [
  {
    key: 'PAR-03',
    name: 'Monedas por desafío',
    description: 'Cantidad de monedas otorgadas por completar un desafío',
    value: 50,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-06',
    name: 'Precio de una vida',
    description: 'Costo en monedas para recuperar una vida en el marketplace',
    value: 100,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-07',
    name: 'Precio de equipamiento',
    description: 'Costo base de ítems de equipamiento y personalización',
    value: 200,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 09 (Mercado)',
  },
  {
    key: 'PAR-12',
    name: 'Vidas iniciales y máximo',
    description: 'Cantidad de vidas iniciales y tope máximo permitido',
    value: 5,
    version: 1,
    status: 'EXTERNAL',
    category: 'ECONOMY',
    sourceTeam: 'Tema 08 (Banco)',
  },
  {
    key: 'PAR-21',
    name: 'Límite de apelaciones consecutivas',
    description: 'Máximo de apelaciones permitidas por alumno en una ventana',
    value: 2,
    version: 1,
    status: 'SUSPENDED',
    category: 'EVALUATION',
    sourceTeam: 'Tema 05 (Prácticos - Suspendido)',
  },
  {
    key: 'PAR-24',
    name: 'Timeout de inactividad de sesión',
    description: 'Minutos de inactividad antes de cerrar la sesión automáticamente',
    value: 30,
    version: 1,
    status: 'EXTERNAL',
    category: 'SECURITY',
    sourceTeam: 'Tema 01 (Usuarios)',
  },
];
