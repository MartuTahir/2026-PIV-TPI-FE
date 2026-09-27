import { Challenge } from '../types/challenge-response';

/**
 * Hardcoded mock challenges for development and testing.
 */
export const MOCK_CHALLENGES: Challenge[] = [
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
    retries: 5,
    approvalThreshold: 70,
    contentReference: 'content/microservices-theory-v1.json',
    createdAt: '2026-03-20T14:15:00',
  },
  {
    id: 'b23cd45e-f67a-890b-cdef-012345678901',
    authorId: '40000000-0000-4000-8000-000000000001',
    type: 'PRACTICAL',
    status: 'DRAFT',
    incomplete: true,
    currentVersion: 1,
    title: 'Implementación de Rate Limiting con Redis',
    description:
      'Desarrollar un filtro reactivo en Spring Boot que limite solicitudes concurrentes por IP utilizando ventanas deslizantes en Redis.',
    difficulty: 'MEDIUM',
    mandatory: true,
    retries: 2,
    approvalThreshold: 75,
    contentReference: null,
    createdAt: '2026-03-25T09:00:00',
  },
  {
    id: 'c34de56f-a78b-901c-def0-123456789012',
    authorId: '40000000-0000-4000-8000-000000000001',
    type: 'THEORETICAL',
    status: 'ARCHIVED',
    incomplete: false,
    currentVersion: 3,
    title: 'Patrones de Resiliencia: Circuit Breaker y Retry',
    description:
      'Conceptos y aplicación de Resilience4j para aislamiento de fallos en cascada y recuperación ante indisponibilidad de microservicios externos.',
    difficulty: 'MEDIUM',
    mandatory: false,
    retries: 3,
    approvalThreshold: 70,
    contentReference: 'content/resilience-patterns-v3.json',
    createdAt: '2026-02-10T11:00:00',
  },
];
