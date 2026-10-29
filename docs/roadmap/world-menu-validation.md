# Validación de menú, audio y nodos del roadmap

## Alcance de la revisión

La entrega comprende las doce pistas por escenario, volúmenes/fades/efectos, el menú unificado, bienestar, ranking real, perfil compartido con el muelle, equipamiento por curso e índice flotante de nodos. Véanse [menú](./world-menu.md), [audio](./stage-audio.md) y [nodos](./floating-node-menu.md).

## Matriz automatizada

| Área              | Comprobaciones                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Música            | Doce escenarios, un reproductor, loop, continuidad, fades, volumen y cancelación de reproducción/autoplay tardíos.                     |
| Assets            | Doce archivos presentes; cabeceras OggS y OpusHead; ningún asset vacío o renombrado desde otro formato.                                |
| Efectos           | Gain maestro independiente de música, silencio, clic único, confirmación de guardar y pasos solo durante movimiento real.              |
| Opciones          | Cinco entradas en el lateral; dos volúmenes, cámara y efectos simultáneos; cambios inmediatos y ESC desde el deslizador.               |
| Navegación        | Apertura/cierre, foco, secciones retenidas, estados vacíos/carga/error/reintento, nodos bloqueados y detalles sin iniciar actividades. |
| Bienestar         | Cuatro pestañas accesibles, historial real, ausencia de datos explícita y recomendación completa con cuatro páginas estables.          |
| Ranking           | Fuente por curso/roadmap, sin filtro de grupo implícito, alias estables, empates sin perder filas, top 10, métricas y encabezado fijo. |
| Perfil            | Datos económicos del curso, XP real, borrador, Guardar, conservación de posición/cámara y descarte de builds tardíos.                  |
| Preview           | Rotación, cuerpo completo, suspensión cuando está oculto y escala constante al cambiar mascotas voladoras.                             |
| Editor compartido | Categorías y opciones completas sin decoración, paletas y color arbitrario mediante GenericInput.                                      |
| Equipamiento      | Contexto del curso, maleta/ranuras compartidas, catálogo disponible sin tarjeta, selección y guardado.                                 |

La vista compacta de ranking conserva cada fila del podio aunque el servicio entregue empates y no envíe la lista completa. Solo identifica como propio un registro anónimo cuando hay una única fila con la posición del estudiante; si la coincidencia es ambigua, mantiene el podio anónimo y agrega la fila propia por separado.

Las pruebas de componentes usan servicios simulados y fixtures declaradas exclusivamente en los specs. Los componentes de producción consultan sus servicios reales; no contienen alumnos, puntuaciones ni balances de demostración.

## Comandos reproducibles

Desde la raíz del frontend, en PowerShell:

```powershell
$env:NG_BUILD_MAX_WORKERS = '1'
$env:VITEST_MAX_WORKERS = '1'
$taskSpecs = @((git diff --name-only --diff-filter=ACMR origin/develop -- '*.spec.ts'), (git ls-files --others --exclude-standard -- '*.spec.ts')) | ForEach-Object { $_ } | Where-Object { $_ -like 'src/*.spec.ts' } | Sort-Object -Unique
$taskSpecs = @(@($taskSpecs) + @('src/app/core/i18n/dictionaries.spec.ts')) | Sort-Object -Unique
$taskArgs = @('ng', 'test', '--no-watch') + @($taskSpecs | ForEach-Object { '--include=' + $_ })
npx @taskArgs
node --test scripts/tests/roadmap-stage-music-assets.test.mjs
npm run verify
node docs/skills/ui-review/scripts/ui-review.mjs --pr --out docs/skills/ui-review/reports/roadmap-menu-pr.md
```

No ejecutar ng build localmente. La compilación productiva corresponde a CI. Los límites de workers se pasan por entorno sin modificar la configuración del proyecto.

En el sandbox de Windows se reprodujo ENOENT al leer temporales de Vitest en una ejecución conjunta. La misma suite se vuelve a ejecutar en el host, conservando su configuración y todas las aserciones; no se omiten tests para evitarlo. Las advertencias de jsdom por canvas/audio corresponden a API multimedia no implementadas; el audio se simula y la degradación sin WebGL se prueba sin requerir GPU.

## Resultado de la entrega

Validación local del 28 de octubre de 2026 después de integrar origin/develop (ed9fc70b2):

- **409 pruebas unitarias aprobadas en 24 archivos**, incluidas las seis comprobaciones de diccionarios.
- **13 pruebas de assets Ogg/Opus aprobadas**: inventario completo de doce pistas y cabeceras válidas.
- **422 comprobaciones aprobadas en total**; no se cuenta una prueba más de una vez por sus reejecuciones.
- Se corrigió la expectativa del test de cámara para el selector unificado y la paridad de las claves reward/xpBoostMarketLink recibidas al integrar develop.
- La revisión de UI no detecta bloqueantes nuevos del harness; sus recomendaciones se justifican debajo.
- **npm run verify aprobado**: ESLint sin errores (230 advertencias), Stylelint, Prettier, foco de overlays, navegación, tokens, uso del kit y commits convencionales. No se incrementan baselines ni se omiten hooks.
- No se ejecutó ng build localmente.

## Revisión de UI y accesibilidad

Se revisan nombres accesibles, etiquetas de controles, progreso de vidas/XP, encabezados de tabla, etiquetas de estado, ESC y foco del modal. Los controles genéricos proceden del kit; los sliders nativos mantienen la excepción existente ui-kit#286.

Decisiones específicas frente al informe automático:

- La recomendación de GenericPagination no conserva todos los números en los extremos para cuatro páginas con la versión instalada. Se mantiene la navegación corta con botones del kit, nombres accesibles y una prueba de estabilidad de páginas, por requerimiento explícito.
- El indicador circular de nivel conserva role=progressbar, etiqueta y rango. GenericProgress no ofrece variante circular en la versión instalada.
- Las cargas breves de paneles remotos conservan spinners del kit con nombre accesible. El modal mantiene dimensiones fijas y no se simulan métricas para dibujar un estado cargado.
- La reserva superior del podio corresponde al encuadre del personaje 3D, no a una separación arbitraria entre textos.
- El title sobre el dato de asistencia ausente pertenece a una celda de solo lectura heredada, no a un botón de ayuda nuevo; la versión compacta conserva la semántica de la página original.
- El círculo arcoíris representa un pigmento seleccionable del avatar; no reemplaza tokens de superficies o acentos del tema.

La revisión estática no demuestra contraste efectivo, ausencia de desbordamiento a cualquier zoom ni comportamiento autenticado de todas las rutas. Esos puntos se verifican con el recorrido manual siguiente.

## Recorrido manual de aceptación

- [ ] Muelle → archipiélago → etapa → actividad: pista correcta, loop, transiciones suaves y silencio fuera del mapa.
- [ ] Autoplay bloqueado y navegación rápida: la interacción reanuda solo el escenario vigente; un error de audio no impide navegar.
- [ ] Abrir Opciones con botón y ESC, modificar música/efectos/cámara y recargar para comprobar persistencia.
- [ ] Tab/Shift+Tab, Escape desde controles y retorno del foco; comprobar zoom 200 % y ventana estrecha.
- [ ] Perfil: categorías completas, color libre, rotación, Idle_A, mascota, Guardar junto a Cerrar y persistencia tras reabrir.
- [ ] Alternar mascotas voladoras: no cambia el encuadre del cuerpo ni recorta los pies.
- [ ] Ranking: comparar con /ranking/:courseId del mismo curso y ámbito; recorrer 10 puestos con cabecera fija y columnas visibles.
- [ ] Bienestar: recorrer las cuatro pestañas, ausencia de datos y paginación de Mejora.
- [ ] Equipamiento: curso correcto, ítems disponibles/equipados, equipar/quitar, recargar y comprobar uso automático en desafíos.
- [ ] Nodos: localizar, abrir detalles, seguir requisitos y cerrar sin cambiar reglas de acceso.

Las capturas aportadas durante la iteración y las comprobaciones HTTP del bundle ayudan a confirmar la versión servida. No sustituyen una nueva ejecución manual autenticada de este checklist. El PR se publica como borrador para esa revisión antes de fusionar.

## Follow-up review validation

The review regression set passed 259 tests across six files: stage music, ranking rules, the full ranking page, compact menu panels, the map page and dictionary parity. Tests cover application-base-relative audio paths, consecutive-place zone boundaries, empty/small cohorts and required World3dService methods in map test doubles. The map suite was rerun after completing the inline mocks (111 passing tests); the other five files passed 148 tests. The sandbox temporary-file ENOENT required running the suite on the host. jsdom still reports its existing unimplemented canvas/media APIs. No ng build was run.

Ogg Opus compatibility was verified against the WebKit Safari 18.4 release article linked in stage-audio.md. Older Apple decoder support remains a documented limitation; no alternate audio assets or Safari playback verification are claimed.

## Second review regression matrix

Final result: 405 tests passed across 12 files. The UI-kit audit reported no new harness blockers; its title-attribute suggestions on app-error-state are component inputs, not native title tooltips. Existing compact spinners, circular XP and 3D headroom retain the rationale above.

New tests first reproduced HUD-focus movement loss (W and ArrowUp), missing controller lock inheritance, late avatar-load draft replacement, compact prerequisite navigation, teacher tie renumbering and ambiguous anonymous own-row replacement. Error-state tests assert the shared alert region and working retries; audio tests assert that unsupported playback is logged without registering an autoplay retry. Coverage also includes editable-field input ownership and the complete-page ranking regression suite.

Authenticated visual/gateway verification remains a manual follow-up; these checks exercise components and engine logic with controlled browser/media doubles. No ng build is used.

## Third review regression validation

All three regressions were reproduced before implementation: missing external profile feedback, inaccessible first custom color from a named preset, and same-stage selections ignored after playback failure. Final focused result: 58 passing tests across five files (stage music, HUD tray, shared harbor editor, menu panels and world settings). The profile integration test uses the real WorldSettingsComponent and MenuProfileComponent with externalActions=true: it saves from the actual host footer, observes applied/local-only feedback, checks there is one Save action and exercises the balance Retry even while save feedback is visible. Color tests cover both named presets and explicit texture-only palettes. Audio tests cover a failed play followed by selecting the same stage and completing its fade-in.

Manual authenticated layout/Safari verification remains pending; the result above is automated component/service evidence.

## Ranking tie fallback regression

When the ranking response omits `list`, tied `top3` rows remain separate and receive the same consecutive places used by the full ranking page. The menu only associates the current student with a podium row when exactly one source row matches their backend position; otherwise the anonymous rows stay anonymous and the student's row is detached. The component regression also checks that each tied row keeps its own badges and the student's detached row keeps the student's metrics.

## Develop conflict resolution (2026-10-29)

Merged origin/develop at 17fc7e5ac779, bringing 169 upstream commits into the PR. The only textual conflict was the reading-progress comment beside the removed readingSummary computed. Resolution keeps develop's student-only reading resource guard and documentation while retaining the PR's removal of the unused computed/import. The automatic avatar-service merge was reviewed: it retains both the menu appearance behavior and develop's student-only global-avatar HTTP checks. No backend migrations were involved.

Selected merge validation: 559 unit tests passed across 27 files, including 105 avatar-persistence/full-ranking checks; one dictionary-parity test failed because Portuguese already lags develop. Direct inspection of origin/develop found 506 missing Portuguese keys and 27 extra keys; the merged tree has 505 missing and 26 extra, since this PR already supplies practicalReview.resultSummary.reward. English and Spanish key sets match. This inherited localization failure is recorded, not suppressed or repaired by inventing translations. The inherited localization check remains pending; this synchronization does not approve or merge the PR. All 13 Opus asset checks also passed. Logs and the key-set comparison are retained under ignored test-results/review-1744.

## Staff menu and Space-key follow-up

Regression tests first reproduced staff sessions seeing five menu entries and the controller cancelling Space on a focused HUD button. The focused suites cover student defaults, teacher/gestor/admin visibility, rejection of unavailable section selection, destruction of a retained equipment panel after capability revocation, native Space default preservation, WASD continuity, profile feedback and the existing PermissionsService catalogue/role matrix. Final affected result: 163 tests pass across four files (including the additional menu revocation test run).

These are component/controller and policy tests, not authenticated gateway evidence. The real teacher response of /bienestar/me, enrollment error toasts, a native browser Space click and the full pack-by-pack gateway walkthrough remain manual checks. The menu now prevents the staff-only navigation paths identified by review. The inherited Portuguese dictionary-parity failure documented above remains pending.
