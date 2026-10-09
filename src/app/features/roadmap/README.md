# Feature `roadmap` (G10)

Todo el código del roadmap vive en esta carpeta (`src/app/features/roadmap/`). La única pieza que la app
conoce es `roadmap.routes.ts` (`ROADMAP_ROUTES`), que se monta bajo `/roadmap`.

## Estructura

```text
roadmap/
├── roadmap.routes.ts        Rutas (relativas a /roadmap). El padre trae el layout y los providers.
├── roadmap.providers.ts     Puertos de datos -> adaptadores. Es lo único que cambia en la Fase 3.
├── pages/                   Componentes contenedor (uno por ruta): <nombre>-page/<nombre>-page.component.ts
├── ui/                      Componentes de presentación y sus datos visuales (íconos, etiquetas)
├── data-access/             Estado y acceso a datos, por concepto
│   ├── roadmap/             Puerto, adaptador en memoria, modelos, store y biomas
│   ├── badges/  bank/  avatar/  tutorial/
│   ├── session/  theme/  feedback/   Servicios de apoyo (rol de vista sobre el AuthService del core, tema, avisos)
│   └── mocks/               Semillas de datos de desarrollo (se borran con los adaptadores en memoria)
├── domain/                  Reglas puras, sin Angular: geometría iso, generación de mundos, quiz
└── engine/                  Motores three.js (mundo 3D, archipiélago, avatar modular, tienda)
```

Los assets estáticos están en `src/assets/roadmap/` (se sirven en `/assets/roadmap/...`):
`world-3d/` (el mundo 3D embebido en un iframe), `world/` (modelos hexagonales) e `img/`.

## Convenciones aplicadas

- Todo en inglés salvo el texto que ve el usuario (ver `ui/labels.ts` para las etiquetas de los enums).
- Nombres en kebab-case con sufijo: `*.component.ts`, `*.service.ts`, `*.store.ts`, `*.models.ts`, `*.routes.ts`.
- Los tests están junto a lo que prueban (`*.spec.ts`) y importan `describe/it/expect/vi` de `vitest`,
  para no depender de los tipos globales del runner.
- Los puertos de datos y los servicios que dependen de ellos se proveen en la ruta
  (`roadmap.providers.ts`), no en `app.config.ts`.

## Contrato con el iframe 3D

`src/assets/roadmap/world-3d/index.html` y `world-3d-page` se hablan por `postMessage`.
Los nombres de los mensajes y de sus campos son parte del contrato: hay que cambiarlos en los dos lados.

- Angular → 3D: `setSections` (`sections`, `xpTotal`, `currentLives`, `streakDays`), `celebrateProgress`, `tutorialControl`.
- 3D → Angular: `enterActivity`, `openUnitPlay`, `openRanking`, `openMaterials`, `tutorialScene`, `tutorialMoved`, `celebrationStarted`.

## Sesión y roles

`data-access/session/roadmap-role.service.ts` deriva el rol de la sesión real (`AuthService.roles()` del core):
`student` ve la vista de alumno; `teacher` y `admin` ven la de profesor. Un profesor o admin puede previsualizar la
vista de alumno con los botones de `ui/role-switch`; esa elección vive solo en memoria (no se persiste) y no es una
decisión de autorización: eso lo decide el back. Los tests proveen la sesión con `provideSessionRole()`
(`roadmap-role.testing.ts`).

## Ranking

El ranking (puerto de datos, adaptador en memoria, reglas, tablas y el gabinete) vive en `features/ranking/`. El roadmap
lo usa desde el mundo 3D (`ranking-panel` como modal) y `roadmap.providers.ts` incluye `RANKING_PROVIDERS`.

## Estilos

No hay Tailwind ni daisyUI: los componentes de la librería (`@2026-p4-fe/ui`: `generic-button`, `generic-badge`,
`generic-card`, `generic-modal`) se usan para botones, insignias, tarjetas y diálogos, y el resto es CSS propio de cada
componente con los tokens de la librería (`--bg-surface`, `--accent-primary`, `--border-subtle`, ...), así que el
modo claro/oscuro de la navbar aplica solo.

- `pages/roadmap-shell/roadmap-shell.component.css` (sin encapsulación de vista) define los alias de tokens de la
  feature (`--rk-*`, `--color-*`), las fuentes (`.title-font`, `.ui-font`), el bloque `.rm-page`/`.rm-bar` de las páginas
  y `.rm-dark`, que aplica los tokens del tema oscuro a las escenas sobre fondos 3D.
- El mapa vertical se dibuja con strings SVG/HTML (`domain/vertical-world`), que Angular no etiqueta para la
  encapsulación: sus reglas son globales y viven en `ui/vertical-world-art`, `ui/vertical-world-nodes` y
  `ui/activity-modal-styles`, componentes sin template que solo cargan estilos (así cada uno queda bajo el límite de 4 kB
  de estilos por componente del build). La paleta de cada bioma es un mapa de variables CSS en
  `ui/vertical-world-art/vertical-world-palette.ts`.
- Varios componentes pasan los 2 kB (aviso, no error, del build de producción); el límite duro es 4 kB.

## Unidades de solo lectura (HU-37)

Las unidades (secciones) son de Cursos: el editor de lista (`pages/course-builder-page`) las muestra de solo
lectura y enlaza a `/courses/:cohortId/sections` (T-37.1). No ofrece alta, renombre, orden ni baja de unidades.

El botón «Sincronizar con Materias» (T-37.2) llama a `POST /roadmap/courses/:cohortId/sections/sync` (HU-36) y
reemplaza el roadmap abierto por el que responde, sin volver a leerlo. Un fallo se muestra junto al botón, no
como toast: con Cursos caído (503) ofrece «Reintentar»; con el curso archivado (409), la sincronización apagada
o sin unidades en Cursos (404) o sin permiso (403) solo lo explica, porque reintentar daría lo mismo. El mock
(`InMemoryRoadmapAdapter`) no tiene Cursos con qué reconciliar y devuelve el roadmap como está.

- **Pendiente — bioma de la unidad**: el bioma es un dato propio del roadmap (no viene de Cursos) y **debe poder
  editarse**. Hasta T-37.1 se cambiaba desde el diálogo «Editar unidad», junto con el nombre; al quitar ese diálogo
  el editor de lista quedó sin forma de cambiarlo. Falta un control que edite solo el bioma, sin tocar nombre ni
  orden (hoy `RoadmapStore.editSection` manda nombre, `xpThreshold` y bioma juntos), y confirmar con el back
  (HU-36) que el bioma se conserva al sincronizar las unidades con Cursos.
- **Pendiente — enlace por unidad**: el enlace va a la lista de secciones de la cohorte. Cuando `Section` traiga el
  id de la sección de Cursos (`course_section_id`, HU-36) debe apuntar a `/courses/:cohortId/sections/:sectionId`.
- **Pendiente — mapa del profesor**: `pages/course-map-page` todavía permite crear, editar, mover y borrar
  unidades; T-37.1 solo cubrió el editor de lista.
- **Pendiente — plantilla**: «Crear desde plantilla» sigue creando unidades propias hasta que la sincronización
  con Cursos (HU-36) la reemplace.

## Pendiente para integrarlo en el monolito

- **Datos**: reemplazar los adaptadores `InMemory*` por adaptadores HTTP con `HttpGenericService` y mapear
  los nombres de campo contra el contrato real del back de TPI (los modelos actuales espejan el back viejo).
  Los datos de demostración (`data-access/mocks/`) se van con los adaptadores en memoria.
- **Lint**: `ng lint` no tiene errores. Quedan 75 avisos (`explicit-function-return-type`, configurada como `warn`
  en TPI), sobre todo en funciones auxiliares de `engine/` y `domain/vertical-world/`.
- **Componentes conectados**: algunos componentes de `ui/` inyectan servicios (`ranking-panel`, `ranking-detail`,
  `avatar-panel`) y deberían pasar a recibir datos por `input()` desde su página.
