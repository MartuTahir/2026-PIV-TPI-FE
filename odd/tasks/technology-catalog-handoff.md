# Catálogo tecnológico: handoff de autoría FE

## Alcance y límites

- Reutilizar selector, store, resolver y resumen existentes en `challenge-content-page`.
- Mantener el diseño aprobado, las reglas y la rúbrica oficial sin cambios.
- Backend inspeccionado en modo lectura: `practical-catalog-correction`, commit `d22c5835`.
- `TechnologySelectionResponse` y `PracticalChallengeRequest` son la autoridad de lenguaje,
  frontend, tecnologías, versión, función de JavaScript y persistencia.
- H2 no tiene plantilla verificada: mostrar la disponibilidad y el motivo del backend, sin
  inventar una plantilla ejecutable. C# conserva únicamente el alcance standalone autorizado.

## Unidad 1: respuesta vigente del resolver

- Conservar ids desconocidos para que no se resuelva silenciosamente un subconjunto válido.
- Asociar cada respuesta con su petición exacta: cambiar modalidad o función invalida la
  respuesta anterior inmediatamente, además de cancelar la petición sustituida.
- Bloquear creación si falla el catálogo o si una tecnología deja de estar disponible.
- Prueba: `npm test -- --include=src/app/features/challenges/practical-challenges/data-access/technology-selection.store.spec.ts`,
  con `VITEST_MAX_WORKERS=1`: **12/12 pasan**.
- Runtime real: pendiente; la prueba unitaria verifica la frontera HTTP con `HttpTestingController`.
- Rollback: store y spec adyacente; no requiere revertir reglas, layout ni backend.

## Evidencia inicial y pendientes

- Antes de modificar el handoff: su spec pasó **120/120** (88,66 s).
- Screenshots, E2E real, teclado/lector/zoom en navegador: pendientes; no se levantaron servidores.
- Sin CI, push, despliegue, issues externos ni cambios en procesos de desarrollo.
- Engram rechazó la escritura: sesión host de Codex no registrada; no se atribuye persistencia exitosa.
