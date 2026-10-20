# HU-C1.2-T4 Front: aviso de solo lectura y acciones deshabilitadas (Grupo 8)

## Objetivo

Mostrar aviso accesible (`generic-callout` con `live`) informando que la comunidad está archivada / en modo solo lectura (`is_read_only`), deshabilitar u ocultar todas las acciones de escritura en la interfaz, y reaccionar ante respuestas 409 `community-read-only` activando el mismo estado y aviso.

## Alcance

- **Estado de solo lectura en store:** Soporte para `readOnlyOverride` activable ante 409 `community-read-only` además de `community.status === 'READ_ONLY'` y `me.isReadOnly === true`.
- **Detección de error 409:** Helper `isCommunityReadOnlyError` que detecta `ProblemDetails` / `ApiError` / `HttpErrorResponse` con slug o tipo `community-read-only`.
- **Aviso en UI base:** Renderizado de `generic-callout` con `tone="warning"`, `[live]="true"`, y tokens del kit en `community-page`, posicionado sobre el contenido y sin fondos teñidos ni bordes izquierdos de color (según §6 de `docs-community/FRONTEND.md`).
- **Acciones de escritura:** Ocultar/deshabilitar botones de escritura (botón de nueva pregunta / acciones mutantes) cuando `isReadOnly()` sea `true`.
- **Textos i18n:** Claves en `src/assets/i18n/es.json` y `en.json`.
- **Tests:** Cobertura unitaria exhaustiva en store, guard y página.
- **Fuera de alcance:** Formularios de creación de hilos/respuestas (HU-C2.2 / HU-C2.3).

## Restricciones

- Convenciones de `AGENTS.md`: componentes standalone, signals readonly, inject(), OnPush, tokens `--tpi-*`, importación única desde `@2026-p4-fe/ui`.
- Prohibido `Co-Authored-By` o atribución a IA en commits.
- Prohibido `ng build` en local.
- Quality gates: `check:fast`, `npm run ui:review -- community`, `npm run test`.
