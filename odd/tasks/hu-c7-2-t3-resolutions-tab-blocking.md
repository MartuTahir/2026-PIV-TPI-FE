# HU-C7.2-T3 — Front: pestaña de resoluciones con aviso de bloqueo

Rama `feature/hu-c7-2-t3-resoluciones-aviso-bloqueo`, base `develop`. Tarea de Taiga: ref #9680 (HU-C7.2, G08 Sprint 03).

## 1. Objetivo y Contexto

Permitir a los estudiantes y docentes consultar la pestaña «Resoluciones» en el feed de la comunidad de la cohorte (`/courses/:cohortId/community`), incorporando el aviso accesible de resoluciones bloqueadas cuando existan entregas que el usuario todavía no puede visualizar según las reglas de negocio de visibilidad (Decisión de diseño D18).

En HU-C7.1-T3 se implementó la autoría de publicaciones de tipo `CHALLENGE_RESOLUTION` (`post_type=CHALLENGE_RESOLUTION`, `challenge_id` obligatorio).
En HU-C7.2 (Backend T1 #9678, T2 #9679), el backend implementó la visibilidad restringida (D18):

- Las resoluciones solo son visibles para docentes, administradores, el autor de la publicación, o cuando la cohorte está archivada (`READ_ONLY`) o el desafío ha sido liberado en la cohorte (`challenge_releases`).
- Para los demás estudiantes, las resoluciones permanecen bloqueadas/ocultas para preservar la integridad académica y la experiencia de resolución individual.
- En la consulta del feed `GET /api/community/cohorts/{cohortId}/posts?tab=resolutions`, el backend devuelve dos campos clave:
  - `locked_count` (entero): cantidad de resoluciones que cumplen los filtros pero están bloqueadas para el usuario autenticado.
  - `unlocks_at` (timestamp ISO-8601, opcional): fecha y hora estimada de desbloqueo cuando las resoluciones bloqueadas pertenecen a un único desafío y la fecha está en el futuro.

## 2. Decisiones de Diseño y Arquitectura

1. **Modelos de Datos y Mapeo en Frontend (`feed.models.ts` & `community-feed.store.ts`)**:
   - Extensión de la interfaz `FeedPage` en `feed.models.ts`:
     - `lockedCount?: number | null;`
     - `unlocksAt?: string | null;`
   - Los interceptores del core mapean automáticamente los campos snake_case `locked_count` y `unlocks_at` a camelCase `lockedCount` y `unlocksAt`.
   - En `CommunityFeedStore`:
     - Exposición de signals derivados:
       - `lockedCount = computed(() => this.lastPage()?.lockedCount ?? 0);`
       - `unlocksAt = computed(() => this.lastPage()?.unlocksAt ?? null);`

2. **Componente Presentacional `CommunityFeedComponent` (`ui/community-feed/`)**:
   - Nuevas entradas reactivas (signals):
     - `lockedCount = input(0);`
     - `unlocksAt = input<string | null>(null);`
   - Estado derivado:
     - `hasLockedResolutions = computed(() => this.query().tab === 'resolutions' && this.lockedCount() > 0);`
     - Formato de fecha de desbloqueo accesible internacionalizado a través de `unlocksAtFormatted = computed(...)` usando `Intl.DateTimeFormat` con la configuración regional activa del usuario (`i18n.locale()`).
   - Renderizado del aviso de bloqueo:
     - Componente institucional `@2026-p4-fe/ui`: `<generic-callout tone="info" role="status" class="locked-callout">`
     - Título: `community.feed.lockedResolutions.title` («Resoluciones bloqueadas» / «Locked resolutions»)
     - Mensaje adaptativo singular/plural:
       - Si `lockedCount === 1`: `community.feed.lockedResolutions.single` («Hay 1 resolución oculta para proteger la experiencia de resolución de los desafíos.»)
       - Si `lockedCount > 1`: `community.feed.lockedResolutions.multiple` («Hay {{ count }} resoluciones ocultas para proteger la experiencia de resolución de los desafíos.»)
       - Si viene `unlocksAt`: concatena o incluye párrafo con la fecha estimada: `community.feed.lockedResolutions.unlocksAt` («Fecha estimada de liberación: {{ date }}.»)
   - Ubicación en el layout:
     - Se ubica dentro del panel de la pestaña, encima de la grilla de publicaciones o del estado vacío, asegurando que el lector de pantalla anuncie el aviso sin desplazar abruptamente el foco.

3. **Manejo de Estados Vacíos en la Pestaña de Resoluciones**:
   - Si `query().tab === 'resolutions'` y no hay publicaciones visibles (`cards().length === 0`):
     - Si hay resoluciones bloqueadas (`lockedCount > 0`), se muestra el `<generic-callout>` explicativo seguido del `<generic-empty-state>` que indica que todavía no hay resoluciones públicas visibles.
     - El botón de acción rápida permite a los estudiantes que ya completaron su intento redactar y publicar su propia solución navegando a `new?tipo=CHALLENGE_RESOLUTION&foro={forumId}`.

4. **Accesibilidad (WCAG 2.2 AA) y D16**:
   - El aviso cuenta con `role="status"` y atributos aria descriptivos.
   - Contraste validado en todos los temas del sistema (`light` y `dark`, `arcade` y `sober`).
   - Uso estricto de componentes `@2026-p4-fe/ui` y variables `--tpi-*`, `--fs-*`, `--space-*`.
   - Navegación por teclado probada con tabs nativos y tabpanel.

5. **Internacionalización (i18n)**:
   - Inclusión simétrica de todas las claves en `src/assets/i18n/es.json` y `src/assets/i18n/en.json`.
   - Claves añadidas:
     - `community.feed.lockedResolutions.title`
     - `community.feed.lockedResolutions.single`
     - `community.feed.lockedResolutions.multiple`
     - `community.feed.lockedResolutions.unlocksAt`
     - `community.feed.emptyResolutions.title`
     - `community.feed.emptyResolutions.description`
     - `community.feed.publishResolution`

## 3. Matriz de Pruebas (SDD / TDD)

- **Unitarias (`community-feed.component.spec.ts`)**:
  - Caso promedio: Cuando `query.tab === 'resolutions'` y `lockedCount > 1`, renderiza el callout con mensaje plural.
  - Caso borde singular: Cuando `lockedCount === 1`, renderiza mensaje singular.
  - Caso borde con fecha estimada: Cuando viene `unlocksAt`, muestra la fecha formateada en el aviso.
  - Caso borde sin fecha estimada: Cuando `unlocksAt` es nulo, renderiza solo la explicación sin fecha.
  - Caso negativo: Cuando `lockedCount === 0` o nulo, el callout no se renderiza en la pestaña de resoluciones.
  - Caso de pestaña no resolución: Cuando `query.tab === 'recent'` o `'popular'`, aunque `lockedCount > 0` el aviso no se muestra.
  - Caso combinado vacío con bloqueo: Renderiza tanto el aviso de bloqueo como el empty state correspondiente.
  - Caso navegación a publicación de resolución: El botón de publicar resolución emite o navega con `tipo=CHALLENGE_RESOLUTION`.
- **Unitarias (`community-feed.store.spec.ts`)**:
  - `lockedCount` y `unlocksAt` se extraen correctamente de la respuesta HTTP del feed.
  - Se limpian o devuelven valores por defecto (0 y null) cuando la respuesta no contiene `locked_count` ni `unlocks_at`.
- **Integración (`community-page.integration.spec.ts` & `community-page.component.spec.ts`)**:
  - Cambio a la pestaña de resoluciones desencadena consulta con `tab=resolutions`.
  - Simulación de respuesta con `locked_count` refleja el aviso en la página de la comunidad.
- **Regresión**:
  - Verificación de no regresión en `post-editor-page.component.spec.ts`, `community.store.spec.ts`, `dictionaries.spec.ts`.
- **Smoke Tests**:
  - Verificación del renderizado del feed con todas las variantes en `npm run check:fast`, `npm run lint:all` y `npm run test`.

## 4. Quality Gates y Criterios de Aceptación

- [x] Especificación ODD documentada previa a la implementación.
- [x] Implementación guiada por pruebas (TDD): pruebas escritas y verificadas.
- [x] Cumplimiento total de AGENTS.md (sin `ng build`, sin `console.log`, imports de UI kit institucional).
- [x] `npm run check:fast`, `npm run check:tokens`, `npm run check:ui-kit` en verde.
- [x] `dictionaries.spec.ts` en verde comprobando sincronía exacta entre `es.json` y `en.json`.
- [x] `local-verify` en verde antes de solicitar el PR.
