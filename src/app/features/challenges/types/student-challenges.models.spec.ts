import { describe, expect, it } from 'vitest';

import { StudentChallengeItem, filterStudentChallenges } from './student-challenges.models';

const MOCK_CHALLENGES: StudentChallengeItem[] = [
  {
    id: 'ch-1',
    cohortId: 'cohort-1',
    cohortName: 'Programación IV',
    title: 'Algoritmos de Ordenamiento',
    description: 'Implementar Quicksort en TypeScript',
    type: 'PRACTICAL',
    difficulty: 'MEDIUM',
    mandatory: true,
    dueDate: '2026-11-01T23:59:59',
    status: 'PENDING',
    score: null,
    approvalThreshold: 70,
    retries: 3,
    retriesUsed: 0,
    coinsReward: 100,
    xpReward: 250,
  },
  {
    id: 'ch-2',
    cohortId: 'cohort-1',
    cohortName: 'Programación IV',
    title: 'Cuestionario de Grafos',
    description: 'Preguntas teóricas sobre recorridos BFS y DFS',
    type: 'THEORETICAL',
    difficulty: 'BASIC',
    mandatory: false,
    dueDate: '2026-11-05T23:59:59',
    status: 'PASSED',
    score: 95,
    approvalThreshold: 60,
    retries: 2,
    retriesUsed: 1,
    coinsReward: 50,
    xpReward: 120,
  },
  {
    id: 'ch-3',
    cohortId: 'cohort-2',
    cohortName: 'Base de Datos II',
    title: 'Optimización de Consultas SQL',
    description: 'Análisis de planes de ejecución y creación de índices',
    type: 'PRACTICAL',
    difficulty: 'ADVANCED',
    mandatory: true,
    dueDate: '2026-10-25T23:59:59',
    status: 'IN_PROGRESS',
    score: null,
    approvalThreshold: 80,
    retries: 1,
    retriesUsed: 0,
    coinsReward: 150,
    xpReward: 350,
  },
];

describe('filterStudentChallenges', () => {
  it('filters by cohortId', () => {
    const result = filterStudentChallenges(MOCK_CHALLENGES, 'cohort-1', 'ALL', 'ALL', '');
    expect(result).toHaveLength(2);
    expect(result.every(c => c.cohortId === 'cohort-1')).toBe(true);
  });

  it('filters by status', () => {
    const result = filterStudentChallenges(MOCK_CHALLENGES, 'ALL', 'PASSED', 'ALL', '');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('ch-2');
  });

  it('filters by type', () => {
    const result = filterStudentChallenges(MOCK_CHALLENGES, 'ALL', 'ALL', 'THEORETICAL', '');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('THEORETICAL');
  });

  it('filters by search query', () => {
    const result = filterStudentChallenges(MOCK_CHALLENGES, 'ALL', 'ALL', 'ALL', 'sql');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('ch-3');
  });

  it('sorts by difficulty', () => {
    const result = filterStudentChallenges(MOCK_CHALLENGES, 'ALL', 'ALL', 'ALL', '', 'difficulty');
    expect(result.map(c => c.difficulty)).toEqual(['BASIC', 'MEDIUM', 'ADVANCED']);
  });
});
