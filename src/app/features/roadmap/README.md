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
│   ├── badges/  bank/  avatar/
│   ├── session/  theme/  feedback/   Servicios de apoyo (rol de vista sobre el AuthService del core, tema, avisos)
│   └── mocks/               Semillas de datos de desarrollo (se borran con los adaptadores en memoria)
├── domain/                  Reglas puras, sin Angular: geometría iso, generación de mundos, quiz
└── engine/                  Motores three.js (mundo 3D, archipiélago, avatar modular, tienda)
```

Los assets estáticos están en `src/assets/roadmap/` (se sirven en `/assets/roadmap/...`):
`world-3d/` (avatar: vista previa en iframe, personaje modular y cosméticos; barcos y animales del hub de islas),
`world/` (modelos hexagonales) e `img/`.

El alumno entra por el hub de islas (`/roadmap/play/:id`) y de ahí al mapa hexagonal de cada sección
(`/roadmap/play/:id/:sectionId`). El mundo 3D viejo de ciudad + islas (`student/course/:id`), el tablero vertical
(`student/section/:id`) y la página de materiales (`student/materials`) se eliminaron; el detalle está en
`docs/roadmap/old-3d-world-removal.md`.

## Convenciones aplicadas

- Todo en inglés salvo el texto que ve el usuario (ver `ui/labels.ts` para las etiquetas de los enums).
- Nombres en kebab-case con sufijo: `*.component.ts`, `*.service.ts`, `*.store.ts`, `*.models.ts`, `*.routes.ts`.
- Los tests están junto a lo que prueban (`*.spec.ts`) y importan `describe/it/expect/vi` de `vitest`,
  para no depender de los tipos globales del runner.
- Los puertos de datos y los servicios que dependen de ellos se proveen en la ruta
  (`roadmap.providers.ts`), no en `app.config.ts`.

## Sesión y roles

`data-access/session/roadmap-role.service.ts` deriva el rol de la sesión real (`AuthService.roles()` del core):
`student` ve la vista de alumno; `teacher` y `admin` ven la de profesor. Ya no hay un selector de vista en pantalla
(el botón Alumno/Profesor era del primer MVP): el rol es siempre el de la sesión, y el back decide la autorización.
Los tests proveen la sesión con `provideSessionRole()` (`roadmap-role.testing.ts`).

## Ranking

El ranking (puerto de datos, adaptador en memoria, reglas, tablas y el gabinete) vive en `features/ranking/`.
`roadmap.providers.ts` incluye `RANKING_PROVIDERS`.

## Estilos

No hay Tailwind ni daisyUI: los componentes de la librería (`@2026-p4-fe/ui`: `generic-button`, `generic-badge`,
`generic-card`, `generic-modal`) se usan para botones, insignias, tarjetas y diálogos, y el resto es CSS propio de cada
componente con los tokens de la librería (`--bg-surface`, `--accent-primary`, `--border-subtle`, ...), así que el
modo claro/oscuro de la navbar aplica solo.

- `pages/roadmap-shell/roadmap-shell.component.css` (sin encapsulación de vista) define los alias de tokens de la
  feature (`--rk-*`, `--color-*`), las fuentes (`.title-font`, `.ui-font`), el bloque `.rm-page`/`.rm-bar` de las páginas
  y `.rm-dark`, que aplica los tokens del tema oscuro a las escenas sobre fondos 3D.
- Varios componentes pasan los 2 kB (aviso, no error, del build de producción); el límite duro es 4 kB.

## Nodos editados desde Cursos (HU-37)

Las unidades (secciones) son de Cursos, y sus nodos se editan donde vive la sección: «Contenido del curso»
(`/courses/:cohortId/general`). La página de Cursos usa los componentes de `embeds/` (API pública en
`embeds/index.ts`, proveedores con `provideRoadmapEditor()`):

- `RoadmapCourseStatusComponent` abre la materia una vez por página y, después de leer el roadmap, la sincroniza
  sola con Cursos (`POST /roadmap/courses/:cohortId/sections/sync`, HU-36, T-37.2; ya no hay botón). Con Cursos
  caído (503) ofrece «Reintentar»; con el curso archivado (409) o sin permiso (403) solo lo explica, y un 404
  (sincronización apagada o sin unidades en Cursos) no muestra nada. Si la sincronización saca una unidad con
  nodos, avisa con su nombre y cuántos nodos tenía (T-37.3) hasta que el profesor lo cierra con «Entendido».
- `RoadmapSectionNodesComponent` es la lista «Nodos» de una sección: la unidad es la que se llama como la
  sección (`RoadmapStore.unitOfCourseSection`). Los recursos de la sección son sus nodos de lectura (un archivo
  por `contentId`, un link por su URL); uno sin nodo se crea al editarlo o darle reglas. Arriba, «Bioma de la
  unidad» cambia solo el bioma (el nombre y el orden son de Cursos). Los diálogos se dibujan en un contenedor
  propio al final del `body`, fuera del contexto de apilado de la tarjeta.

`/roadmap/teacher/course/:id` queda como el mapa de la materia (sin edición de unidades); las rutas viejas del
editor de lista redirigen ahí.

- **Roadmaps del curso (HU-57, T-57.3)**: la solapa `/roadmap/teacher/course/:id/roadmaps`
  (`CourseRoadmapsPageComponent`) lista los roadmaps del curso y permite habilitar varios, crear, renombrar, elegir
  el principal, el modo de XP (`COURSE`/`ROADMAP`) y archivar. Lee con `httpResource`
  (`CourseRoadmapsService`) y recarga la lista después de cada cambio.
- **Mapa de otro roadmap**: `/roadmap/teacher/course/:id/map?roadmap=<id>` abre un roadmap que no es el
  principal. `RoadmapStore.open(courseId, roadmapId)` lo anota en `RoadmapSelection` y `HttpRoadmapAdapter` lee
  `GET /roadmaps/{id}` y crea unidades con `POST /roadmaps/{id}/sections`. Ese roadmap no se sincroniza con
  Cursos (la sincronización es del principal). Sin el parámetro, todo sigue igual (`GET /courses/{id}`).

- **Pendiente — id de la sección**: sección y unidad se emparejan por nombre. Cuando `Section` traiga
  `course_section_id` (HU-36) el emparejamiento debe ser por id.
- **Pendiente — plantilla**: `RoadmapStore.initFromTemplate` llama a `init-mvp`, que el back ya no tiene; no se
  usa desde la UI y se puede borrar.

## Pendiente para integrarlo en el monolito

- **Datos**: reemplazar los adaptadores `InMemory*` por adaptadores HTTP con `HttpGenericService` y mapear
  los nombres de campo contra el contrato real del back de TPI (los modelos actuales espejan el back viejo).
  Los datos de demostración (`data-access/mocks/`) se van con los adaptadores en memoria.
- **Lint**: `ng lint` no tiene errores. Quedan 75 avisos (`explicit-function-return-type`, configurada como `warn`
  en TPI), sobre todo en funciones auxiliares de `engine/`.
- **Componentes conectados**: algunos componentes de `ui/` inyectan servicios (`ranking-panel`, `ranking-detail`,
  `avatar-panel`) y deberían pasar a recibir datos por `input()` desde su página.
