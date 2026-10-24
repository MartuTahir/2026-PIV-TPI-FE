# Eliminación del mundo 3D viejo (ciudad + islas)

> Rama `feature/remove-old-3d-world` · G10 roadmap · octubre 2026

## Por qué

El alumno recorre el roadmap por el **hub de islas** (`/roadmap/play/:id`) y, desde ahí, el **mapa hexagonal** de
cada sección (`/roadmap/play/:id/:sectionId`). El mundo 3D viejo de "ciudad + islas" (`/roadmap/student/course/:id`)
quedó sin uso, pero seguía en el repo: confundía (su página y su motor se llamaban `world-3d`, igual que el motor
del mapa hexagonal) y sumaba ~18 MB de assets.

## Qué se borró

| Qué                                                                      | Ruta                                                                                                      |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Página del mundo viejo (host del iframe) y sus specs                     | `src/app/features/roadmap/pages/world-3d-page/`                                                           |
| App estática Three.js del mundo (~9.700 líneas)                          | `src/assets/roadmap/world-3d/index.html`                                                                  |
| Scripts que solo cargaba esa app                                         | `src/assets/roadmap/world-3d/tutorial-bridge.js`, `progress-celebration.js`                               |
| Assets que solo cargaba esa app                                          | `src/assets/roadmap/world-3d/Assets/{City,Space,House,Structures,Pets,Decoration}`                        |
| Tablero vertical "estilo Mario" (se entraba desde una casa de la ciudad) | `pages/section-map-page/`, `domain/vertical-world/`, `ui/vertical-world-art/`, `ui/vertical-world-nodes/` |
| Página de materiales (se abría desde el Templo de la ciudad)             | `pages/materials-page/`                                                                                   |
| Tutorial del mundo viejo                                                 | `data-access/tutorial/`, `ui/tutorial-card/`                                                              |
| Código que solo usaban esas páginas                                      | `ui/activity-modal-styles/`, `domain/resource-embed.util.ts`                                              |

Rutas eliminadas de `roadmap.routes.ts`: `student/course/:id`, `student/section/:id` y `student/materials`. Si
alguien entra a una de ellas, el comodín `**` lo lleva al inicio de su rol.

También desaparece el contrato por `postMessage` entre la página y el iframe (`setSections`, `celebrateProgress`,
`tutorialControl`, `enterActivity`, `openUnitPlay`, `openRanking`, `openMaterials`, `tutorialScene`,
`tutorialMoved`, `celebrationStarted`): no queda nadie que lo emita ni lo escuche.

## Qué se cambió

- **Links que llevaban al mundo viejo** → ahora van al hub de islas `['/roadmap/play', cohortId]` (mismo id):
  - `features/dashboard/pages/dashboard-page` (`openCourse`)
  - `features/courses/pages/course-list-page` (`openStudentCourse`)
  - `features/profile/pages/profile-page` (`openCourse`, solo para alumnos)
  - y sus specs.
- **Comentarios** que nombraban la ciudad o `index.html`: el personaje se edita actualmente en el HUD de Harbor
  (`/harbor?editor=true`), que escribe la misma configuración (`modular_character_config`). La ruta antigua de
  edición de Roadmap se retiró al unificar el editor en Harbor.
- **Texto visible**: el tooltip del mapa hexagonal decía "Tu personaje creado en la ciudad"; ahora dice
  "Tu personaje del editor de avatar".
- `src/app/features/roadmap/README.md` actualizado.

## Qué NO se tocó (sigue en uso)

- **Hub de islas**: `pages/worlds-page/`, `engine/archipelago-3d.service.ts` y sus assets
  (`world-3d/Assets/Vehicles`, `world-3d/Dolphin.glb`, `world-3d/Whale.glb`).
- **Mapa hexagonal**: `pages/hex-world-page/`, `engine/world-3d.service.ts` (a pesar del nombre, es el motor del
  mapa hexagonal), `domain/world-gen/` y `src/assets/roadmap/world/`.
- **Avatar** (lo usan el mapa hexagonal y el editor de avatar): `world-3d/avatar-preview.html`, `avatar-glb.js`,
  `avatar-modular-core.js`, `world-3d/Assets/{CharacterV2,Avatar}`.
- `world-3d/Assets/Cosmetics` (con `cosmetics.js`) se borró después: solo lo cargaba `avatar-preview.html`,
  y el avatar actual usa los cosméticos de `assets/harbor/cosmetics/`.

## Pendiente sugerido

- Renombrar `engine/world-3d.service.ts` (por ejemplo, a `hex-world-3d.service.ts`) y mover los archivos de avatar de
  `assets/roadmap/world-3d/` a `assets/roadmap/avatar/`, para que el nombre `world-3d` deje de confundir. No se hizo
  acá para no pisar los PRs abiertos que tocan esos archivos.
- `docs/performance/HT-08-1-3d-baseline.md` mide la ruta borrada; se deja como registro histórico.
