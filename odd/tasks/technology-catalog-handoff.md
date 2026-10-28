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

- Commit: `5e116c980`.
- Conservar ids desconocidos para que no se resuelva silenciosamente un subconjunto válido.
- Asociar cada respuesta con su petición exacta: cambiar modalidad o función invalida la
  respuesta anterior inmediatamente, además de cancelar la petición sustituida.
- Bloquear creación si falla el catálogo o si una tecnología deja de estar disponible.
- Prueba: `npm test -- --include=src/app/features/challenges/practical-challenges/data-access/technology-selection.store.spec.ts`,
  con `VITEST_MAX_WORKERS=1`: **12/12 pasan**.
- Runtime real: pendiente; la prueba unitaria verifica la frontera HTTP con `HttpTestingController`.
- Rollback: store y spec adyacente; no requiere revertir reglas, layout ni backend.

## Unidad 2: handoff con la composición resuelta

- Commit: `84da12b6b`.
- El formulario utiliza los mismos `TechnologySelectorComponent`, `TechnologySelectionStore`
  y `TechnologyCompositionSummaryComponent` que la creación. No quedan selects independientes
  de lenguaje/frontend ni una segunda matriz de compatibilidad.
- Se envían las tecnologías, lenguaje, frontend, versión, función y persistencia de la respuesta
  vigente. La prueba de transporte de H2 no lo habilita: su disponibilidad sigue siendo del backend.
- Los parámetros de ruta solo precargan el destino: hace falta confirmar la selección completa;
  resolver el primer checkbox no dispara creación ni navegación automática.
- Un cambio de modalidad invalida la respuesta inmediatamente. Se bloquean peticiones fallidas,
  selecciones no resueltas, lecturas pendientes y envíos duplicados durante la preparación.
- Los desafíos persistidos no pasan por creación ni ofrecen reemplazo de composición: se conservan
  archivos, configuración, borradores y rúbrica incluso sin catálogo; cancelar navegación mantiene
  los cambios. No se deduce publicación a partir de `provisioningStatus: READY`.
- Rollback: componente `challenge-content-page` y su spec; la unidad 1 sigue siendo independiente.
- La unidad supera aproximadamente 400 líneas de diff porque reemplaza el flujo anterior y sus
  pruebas obsoletas conjuntamente; no se separaron tests del comportamiento ni se comprimió código.
- Verificación estática: `npm run check:fast`, `npm run verify`, `npx tsc --noEmit -p tsconfig.app.json`
  y `npx tsc --noEmit -p tsconfig.spec.json` pasan. `verify` informa 220 warnings, sin errores.
- Prueba final con `VITEST_MAX_WORKERS=1`: **294/294 pasan en 4 specs** (35,75 s):
  `challenge-content-page.component.spec.ts`, `technology-selection.store.spec.ts`,
  `challenge-authoring.service.spec.ts` y `challenge-create-page.component.spec.ts`.
- El gate informa 7 controles nativos menos que el baseline; no se modificaron reglas ni baselines.
- Modo de revisión: `disabled/unmanaged`; no se activó RDD ni se ejecutaron actores de revisión.

## Evidencia inicial y pendientes

- Antes de modificar el handoff: su spec pasó **120/120** (88,66 s).
- Screenshots, E2E real, teclado/lector/zoom en navegador: pendientes; no se levantaron servidores.
- Sin CI, push, despliegue, issues externos ni cambios en procesos de desarrollo.
- Engram rechazó la escritura: sesión host de Codex no registrada; no se atribuye persistencia exitosa.

## Unidad 3: correcciones de la revisión (RDD)

- Agregar componente: la vista previa inicial se pide una sola vez; mientras el borrador tenga
  `.tpi/composition.json` sin guardar, el siguiente componente se arma sobre esa copia.
- La composición inicial nunca reemplaza un archivo del borrador con otro contenido: se detiene sin
  cambios y lo explica (`componentAdd.notice.initialPathExists`), igual que el merge del componente.
- Modalidades: se ofrecen las que el formulario sabe crear y el catálogo publica para el lenguaje
  resuelto (`challenge_types`); se eliminó la matriz local `creatablePracticalTypes`.
- Todas las preguntas de `questions[]` se explican; la pregunta `backend` se responde marcando la
  tecnología ofrecida. Solo el texto de estado es `aria-live`; los controles quedan fuera.
- Dificultad: ya cubierta por las pruebas de creación y edición; sin cambios.
