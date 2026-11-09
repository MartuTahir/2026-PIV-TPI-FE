# Plan de tareas de la comunidad

Sale de `docs/qa/informe.md` (QA del 2026-11-04) y de las decisiones del equipo. Cada tarea es una funcionalidad completa: si toca back y front, trae las dos partes; si es de un solo lado, queda en ese lado.

- **Backend revisado en:** `origin/develop` de `2026-P4-BE/tpi-community` (incluye el PR #294).
- **Rama del front:** cada tarea sale de `develop`, en su propia rama y su propio PR.

## Resumen

| ID   | Tarea                                                  | Dónde                   | Prioridad | Informe                |
| ---- | ------------------------------------------------------ | ----------------------- | --------- | ---------------------- |
| T-01 | Reportar comentarios y menú ⋮ del comentario           | Back + Front            | Media     | C-10, M-01             |
| T-02 | "Rechazar" un reporte aparece en la auditoría          | Back + Front            | Media     | C-14                   |
| T-03 | Diferenciar las resoluciones de desafío                | Front (+ Back opcional) | Media     | M-03                   |
| T-04 | Post eliminado no debe exponer título ni respuestas    | Solo Back               | Alta      | C-07                   |
| T-05 | El hilo muestra "Resuelta" con una respuesta aceptada  | Solo Front              | Alta      | C-01                   |
| T-06 | El editor se traba tras "Salir sin publicar"           | Solo Front              | Alta      | C-06                   |
| T-07 | Los formularios de los modales se reinician al abrirse | Solo Front              | Media     | C-11, C-13             |
| T-08 | ⋮ de la respuesta arriba a la derecha                  | Solo Front              | Media     | M-01                   |
| T-09 | Tooltips en los botones de solo ícono                  | Solo Front              | Media     | M-02                   |
| T-10 | Rótulo "Primera respuesta" sin "mediana" y con ayuda   | Solo Front              | Baja      | M-04                   |
| T-11 | Aviso por etiqueta de más de 50 caracteres             | Solo Front              | Media     | C-17                   |
| T-12 | Foco al quitar un adjunto                              | Solo Front              | Baja      | C-18                   |
| T-13 | Textos y detalles menores                              | Solo Front              | Baja      | C-09, C-15, C-03, C-21 |

Las tareas T-04 a T-13 no dependen entre sí, salvo lo que diga cada una.

---

## Tareas de back y front

### T-01. Reportar comentarios y menú ⋮ del comentario

Decisión: el comentario debe poder reportarse (C-10). El ⋮ del comentario (M-01) se hace aquí para no sumar un botón suelto por cada acción.

**Back**

- El tipo `COMMENT` ya existe en `develop` (`ReportTargetType`, `ReportTargetCohorts`, `ReportTargetSummaryService`, `ContentHiddenStateService`).
- Falta leer y confirmar el endpoint que crea el reporte: que acepte `targetType: COMMENT`, rechace comentarios propios y eliminados, y respete la cohorte de solo lectura.
- Agregar un test que lo fije si no existe.

**Front**

- En `ui/comment-thread`, reemplazar la papelera por un menú ⋮ en el encabezado del comentario, con "Eliminar" y "Reportar".
- "Reportar" abre el modal de reporte que ya existe, con `targetType: 'COMMENT'`.
- Reglas: no se reporta contenido propio ni en cohorte de solo lectura.
- La bandeja de moderación muestra el tipo "Comentario" y "Ver hilo" lleva al comentario.

**Orden:** primero confirmar el back (corto), luego el front.

**Cómo probar:** un alumno reporta un comentario ajeno; el profesor lo ve en la bandeja como "Comentario", entra con "Ver hilo", lo oculta y lo restaura. En un comentario propio no aparece "Reportar". El ⋮ abre con Enter o Espacio, cierra con Esc y devuelve el foco al botón.

### T-02. "Rechazar" un reporte aparece en la auditoría

Decisión: debe aparecer (C-14).

**Back**

- Crear una acción de auditoría nueva, por ejemplo `DISMISS_REPORT`, con actor, razón y hora, cada vez que se rechaza un reporte.
- Revisar si la tabla de auditoría tiene una restricción (`CHECK`) o un enum que limite las acciones y necesite migración.
- Hoy en `develop` no existe esa acción.

**Front**

- Agregar la acción a `MODERATION_AUDIT_ACTIONS` (`data-access/community.models.ts`); de ahí sale el filtro "Acción".
- Agregar la etiqueta `community.moderation.audit.actions.<ACCIÓN>` en `es.json`, `en.json` y `pt.json`.
- Actualizar `data-access/moderation-audit.spec.ts`, que compara la lista con otra.

**Orden:** el front puede ir antes o a la vez, porque agregar una acción que todavía no llega no rompe nada. Si sale solo el back, la fila se ve como "Acción desconocida".

**Cómo probar:** rechazar un reporte con razón; en Auditoría aparece la fila con actor, razón y hora, y el filtro "Acción" la encuentra.

### T-03. Diferenciar las resoluciones de desafío

Decisión: se hace una insignia "Resolución" con el mismo estilo que las de estado ("Sin respuesta", etc.) (M-03).

**Front (se puede hacer ya)**

- Insignia "Resolución" con ícono y texto, con `GenericBadge`, en el encabezado de la tarjeta del feed.
- La misma insignia en el encabezado del hilo y en la columna de tipo de la bandeja de moderación (hoy dice "Pregunta" o "Respuesta").
- Opcional: barra de acento a la izquierda con tokens `--tpi-*`. Nunca como única señal.

**Back + Front (opcional, queda para después)**

- La línea "Resolución del desafío: <nombre>" bajo el título necesita que el ítem del feed traiga `challengeId` y el nombre del desafío. Hoy no los trae.
- Back: agregarlos al ítem del feed. Front: mostrar la línea con enlace, reusando `ui/challenge-resolution-link`.

**Sin definir:** qué estado muestra una resolución. "Sin respuesta" y "0 respuestas" pueden no ser lo relevante; quizá "Validada por el docente" (`is_teacher_validated`).

**Cómo probar:** en la pestaña "Todas", una resolución y una pregunta se distinguen sin leer el título, también en escala de grises y con lector de pantalla.

---

## Tareas solo de back

### T-04. Un post eliminado no debe exponer título ni respuestas

Decisión: es solo del back (C-07). El front no hace nada.

- Hoy `GET /api/community/posts/<id>` de un post eliminado devuelve `200` con `title`, `is_deleted: true` y, en `answers`, el texto completo de las respuestas. El cuerpo y los comentarios sí llegan vacíos.
- Opciones: devolver 404 a quien no sea staff, o vaciar título y respuestas como ya se hace con los comentarios.
- Además la visita de un alumno suma una vista al post eliminado.
- Agregar un test que fije qué devuelve el endpoint por rol (staff y alumno) para un post eliminado.

**Cómo probar:** con un alumno, abrir la URL de un post eliminado y mirar `answers[].content_markdown`.

**Relacionado:** C-16 (contenido oculto) es de la misma familia; ver "Sin cerrar".

---

## Tareas solo de front

### T-05. El hilo muestra "Resuelta" con una respuesta aceptada

C-01. El backend nunca pone un post en `SOLVED` ni en `ANSWERED`: `status` solo cambia por moderación. Aceptar una respuesta solo marca `isAccepted` en la respuesta. Por eso se arregla en el front.

- El feed ya deriva "Resuelta" de `hasAcceptedAnswer` (`data-access/feed-view.ts:259`).
- El hilo usa `statusBadgeTone(p.status)` (`pages/thread-page/thread-page.component.html:111`). Hacer que muestre "Resuelta" cuando alguna respuesta tiene `isAccepted`.
- Mantener intactos los estados de moderación (cerrada, bloqueada, duplicada, oculta).

**Cómo probar:** aceptar una respuesta y comparar la insignia del feed con la del hilo; deben coincidir. Quitar la aceptación y comprobar que vuelven a coincidir.

### T-06. El editor se traba tras "Salir sin publicar"

C-06. En `/community/posts/:id/edit`, tras "Salir sin publicar" la URL no cambia y deja de funcionar toda navegación hasta recargar.

- Reproducirlo primero. Las pistas están en `pages/post-editor-page/post-editor-page.component.ts` (`canLeave` y `resolveLeave`, cerca de la línea 547) y `core/guards/unsaved-changes.guard.ts`.
- Hipótesis sin confirmar: el modal emite `cancelled` además de `confirmed`, o antes, y la promesa de navegación se resuelve en `false`.
- Detalle de texto: en modo edición el modal dice "¿Salir sin publicar?" aunque no se está publicando. Usar un texto propio de edición.
- El panel embebido de crear no tiene el problema; no tocarlo.
- Probar también el botón Atrás del navegador, que no se probó.

**Cómo probar:** editar el título, "Cancelar" > "Salir sin publicar": vuelve al hilo y la navegación sigue funcionando. "Seguir escribiendo" conserva el borrador.

### T-07. Los formularios de los modales se reinician al abrirse

C-11 y C-13, con una sola corrección compartida.

- El modal de reporte conserva la descripción anterior después de un envío exitoso (`64/500` al reabrir).
- Los diálogos de decisión de moderación conservan la razón anterior, incluso entre dos acciones iguales.
- Hacer que cada apertura empiece vacía. Recargar la página ya lo deja vacío, así que el estado se conserva en el componente entre aperturas.

**Cómo probar:** reportar, volver a abrir "Reportar" en el mismo hilo y ver `0/500`; en moderación, rechazar y luego abrir "Ocultar" y ver el campo vacío.

### T-08. ⋮ de la respuesta arriba a la derecha

M-01, parte de la respuesta. El del comentario va en T-01.

- Mover el dropdown de `thread-page.component.html:707-714` al encabezado de la respuesta (autor · fecha · ⋮ a la derecha).
- Dejar en el pie solo "Aceptar respuesta" y "Validar".
- La tarjeta del feed y la pregunta del hilo ya cumplen.

**Cómo probar:** el ⋮ abre con Enter o Espacio, cierra con Esc y devuelve el foco al botón; en una respuesta aceptada el pie solo tiene los botones de acción; en móvil el área táctil es de al menos 24 px.

### T-09. Tooltips en los botones de solo ícono

M-02.

- En `community-post-card.component.html:58-89`, envolver con `generic-tooltip` la estrella y el enlace.
- Estrella: "Destacar" o "Quitar destacado" según el estado.
- Enlace: **"Copiar enlace"**, en el tooltip y en el `aria-label` (hoy se llama "Compartir"). El nombre accesible tiene que coincidir con lo que se ve.
- Antes de aplicar el mismo criterio a los demás botones solo de ícono (⋮, votos, ver, descargar y eliminar adjunto), revisar cuáles ya tienen tooltip.
- Actualizar las claves en `es.json`, `en.json` y `pt.json`.

**Cómo probar:** el tooltip aparece con el mouse y con el foco del teclado, se cierra con Esc sin mover el foco y no tapa el botón vecino.

### T-10. Rótulo "Primera respuesta" sin "mediana" y con ayuda

M-04. El mínimo de respuestas para mostrar el dato quedó **descartado**: el bloque se queda como está.

- Cambiar el rótulo a "Primera respuesta" en `community.about.stats.median` y `dashboards.course.summary.community.medianFirstResponse` (`es.json`, `en.json`, `pt.json`).
- Agregar la ayuda con el ícono "i" (skill `help-hint`) con el texto: "La mitad de las preguntas recibió su primera respuesta en este tiempo o menos."
- La palabra "mediana" puede quedar solo en esa ayuda.

**Cómo probar:** ninguna de las dos pantallas dice "mediana" en el rótulo, la ayuda se abre con teclado y con 0 respuestas se sigue viendo el texto `noMedian`.

### T-11. Aviso por etiqueta de más de 50 caracteres

C-17. Hoy una etiqueta de más de 50 caracteres se descarta sin avisar y el post se crea sin ella.

- Al apretar la coma con una etiqueta demasiado larga, mostrar un aviso ("cada etiqueta debe tener entre 1 y 50 caracteres") y marcar el campo (`aria-invalid`, `aria-describedby`).
- Si queda texto sin convertir en etiqueta al publicar, bloquear el envío con un error en vez de perderlo.
- Opcional: `maxlength` en el campo, como ya tienen el título y el cuerpo.

**Cómo probar:** escribir 52 caracteres y la coma; aparece el aviso. Publicar con ese texto en el campo no crea el post sin avisar.

### T-12. Foco al quitar un adjunto

C-18. Después de quitar un archivo de la cola, o de confirmar el borrado de un adjunto en el hilo, el foco cae en `<body>`.

- El foco pasa al siguiente adjunto, al anterior si era el último, o a "Elegir archivos" si no queda ninguno.
- Aplica en el panel (modal) y en el hilo.

**Cómo probar:** con teclado, quitar un archivo y comprobar que `document.activeElement` queda dentro del panel.

### T-13. Textos y detalles menores

Cuatro arreglos chicos que pueden ir en un mismo PR:

- **C-09:** en `/community/moderation`, el mensaje de "acceso denegado" para un alumno dice que no pertenece a la cohorte. Usar un texto específico ("Esta sección es solo para el equipo de moderación") y un botón que vuelva a la comunidad.
- **C-15:** el título de la pestaña pasa a "Mis cursos" al cambiar el filtro de estado de la bandeja. Debe seguir siendo "Moderación · Comunidad".
- **C-03:** "No encontramos este hilo" (404) ofrece "Reintentar", que no puede tener éxito. Quitarlo en ese caso.
- **C-21:** el modal "Adjuntar archivos" muestra `0.0 MB` para un archivo de 8 bytes; el hilo muestra `8 B`. Usar `formatFileSize` en los dos.

---

## Fuera de nuestro alcance

- **C-12 (hover de "Moderación" sin el badge):** lo arregla el kit. Issue abierto: ui-kit#373 (texto en `docs/qa/ui-kit-issue-generic-list-item-trailing.md`). Si el front necesita un parche mientras tanto, debe llevar `TODO(ui-kit#373)`.
- **C-20 (archivo inválido mezclado con uno demasiado grande):** probablemente del kit (`GenericFileModal`). Reproducir con un selector real antes de abrir un issue.

## Sin cerrar

- **C-16 (texto de una respuesta oculta visible bajo el aviso de moderación):** es una sospecha. Solo hay un alumno inscripto en el curso, así que falta probarlo con un tercero. Si se confirma, se suma a T-04 (backend).
- **C-19 (doble `role="alert"` anidado en los errores de adjunto):** a verificar con un lector de pantalla antes de decidir si se corrige (`ui/post-attachment-upload`).

## Descartados

| ID                          | Motivo                                                                |
| --------------------------- | --------------------------------------------------------------------- |
| C-04                        | La imagen markdown como link es intencional                           |
| C-05                        | El 503 puntual de `/git` queda fuera de la comunidad                  |
| C-08                        | No se llega al editor de `/community/new`: crear un post usa el panel |
| M-04 (mínimo de respuestas) | Se deja el bloque "Acerca de la comunidad" como está                  |

## Orden sugerido

1. **Mayores:** T-05 y T-06 (front), y avisar a backend por T-04.
2. **Compartidas:** T-07, y en paralelo la parte de backend de T-01 y T-02.
3. **Funcionalidades:** T-01 y T-02 completas, T-08, T-09 y T-03 (insignia).
4. **Resto:** T-10, T-11, T-12 y T-13.
