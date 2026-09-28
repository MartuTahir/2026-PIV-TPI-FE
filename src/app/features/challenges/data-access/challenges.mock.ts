import { Challenge, ChallengeResponse } from '../types/challenge-response';

/**
 * Hardcoded mock challenges matching the backend contract.
 */
export const MOCK_CHALLENGES: Challenge[] = [
  {
    id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    authorId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    type: 'PRACTICAL',
    status: 'DRAFT',
    incomplete: true,
    currentVersion: 1,
    title: 'Desafío de Recursión',
    description:
      'Implementar un algoritmo recursivo para resolución de estructuras arbóreas y optimización con memoización.',
    difficulty: 'MEDIUM',
    mandatory: true,
    retries: 3,
    approvalThreshold: 70,
    contentReference: null,
    createdAt: '2026-09-27T17:50:00',
  },
  {
    id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    authorId: '40000000-0000-4000-8000-000000000001',
    type: 'PRACTICAL',
    status: 'PUBLISHED',
    incomplete: false,
    currentVersion: 2,
    title: 'Optimización de Consultas SQL y Normalización',
    description:
      'Diseñar y optimizar consultas complejas en PostgreSQL utilizando índices compuestos y analizando planes de ejecución con EXPLAIN ANALYZE.',
    difficulty: 'ADVANCED',
    mandatory: true,
    retries: 3,
    approvalThreshold: 80,
    contentReference: 'content/sql-optimization-v2.md',
    createdAt: '2026-03-15T10:30:00',
  },
  {
    id: 'a12bc34d-e56f-789a-bcde-f01234567890',
    authorId: '40000000-0000-4000-8000-000000000001',
    type: 'THEORETICAL',
    status: 'PUBLISHED',
    incomplete: false,
    currentVersion: 1,
    title: 'Fundamentos de Arquitectura de Microservicios',
    description:
      'Evaluación teórica sobre desacoplamiento de servicios, Service Discovery (Eureka), API Gateways y consistencia eventual en sistemas distribuidos.',
    difficulty: 'BASIC',
    mandatory: false,
    retries: 2,
    approvalThreshold: 70,
    contentReference: 'content/microservices-theory-v1.json',
    createdAt: '2026-03-20T14:15:00',
  },
];

/**
 * Paginated envelope representing the mock challenges response.
 */
export const MOCK_CHALLENGE_RESPONSE: ChallengeResponse = {
  content: MOCK_CHALLENGES,
  page: 0,
  size: 5,
  totalElements: MOCK_CHALLENGES.length,
  totalPages: 1,
};
