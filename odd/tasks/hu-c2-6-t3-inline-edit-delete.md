# HU-C2.6-T3 (frontend) — Edición en línea y borrado con confirmación en página (#9617)

## Objetivo

Implementar la edición en línea y el borrado lógico con confirmación dentro de la página para publicaciones (`POST`) y respuestas (`ANSWER`) en `ThreadPageComponent` (`src/app/features/community/pages/thread-page/`), respetando la matriz de permisos D8, las convenciones del UI kit `@2026-p4-fe/ui` y las especificaciones del prototipo UX (§6.1).

## Alcance

- **IN**:
  - `community.models.ts`:
    - `UpdatePostRequest`: `{ title?: string; tags?: string[]; contentMarkdown?: string; reason?: string }`
    - `UpdateAnswerRequest`: `{ contentMarkdown?: string; reason?: string }`
  - `community.service.ts`:
    - `updatePost(postId, request)` -> `Observable<PostDetail>` (`PATCH /community/posts/{postId}`)
    - `deletePost(postId)` -> `Observable<void>` (`DELETE /community/posts/{postId}`)
    - `updateAnswer(answerId, request)` -> `Observable<ThreadAnswer>` (`PATCH /community/answers/{answerId}`)
    - `deleteAnswer(answerId)` -> `Observable<void>` (`DELETE /community/answers/{answerId}`)
    - Unit tests en `community.service.spec.ts`.
  - Diccionarios i18n (`src/assets/i18n/es.json` y `en.json`):
    - Acciones del menú desplegable: `community.thread.actions.label`, `edit`, `delete`
    - Formulario de edición: títulos, campos (`title`, `tags`, `content`, `reason`), hints, errores de validación, botones guardar/cancelar
    - Modal de confirmación de borrado: títulos, mensajes específicos para post y respuesta, confirm, cancel
    - Aviso de contenido borrado: `community.thread.deletedByAuthor` («Eliminado por su autor»)
    - Toasts de feedback para actualización y borrado
  - `ThreadPageComponent` (`thread-page.component.ts`, `html`, `css`):
    - Menú contextual ⋮ (`GenericDropdown` con `iconOnly`, ícono `more-vertical`, label accesible) arriba a la derecha de la pregunta y de cada respuesta.
    - Opciones «Editar» y «Eliminar» en texto plano sin íconos. Visible sólo si los permisos del usuario lo permiten.
    - Matriz de permisos para visibilidad y habilitación:
      - Autor puede editar su propio post/respuesta si la publicación no está `LOCKED`, no está borrada y la comunidad no está en `READ_ONLY`. No requiere `reason`.
      - Staff (`ADMIN`, `PROFESSOR`, `GESTOR`) puede editar posts y respuestas ajenas (requiere campo `reason` obligatorio).
      - Alumno moderador con `canEditTagsAndTitles` puede editar título y etiquetas de post ajeno (no markdown de post, no respuestas). Requiere `reason`.
      - Autor o Staff pueden borrar publicación o respuesta (si no está borrada y no está en `READ_ONLY`).
    - Edición en línea estilo Reddit:
      - Reemplaza el texto en su lugar sin desplazar la fila inferior de acciones.
      - Validación reactiva (recalculada tras el primer intento de envío).
      - Banner de resumen de errores (`GenericCallout [tone]="danger"`) que desaparece cuando los errores se corrigen.
      - Cancelar restaura la visualización normal sin mutar el contenido.
    - Confirmación de borrado en página:
      - `<generic-confirm-modal>` con `[destructive]="true"` (sin usar `window.confirm()`).
      - Borrado exitoso actualiza el estado local (`isDeleted: true`) y muestra «Eliminado por su autor» sin el menú de acciones.
    - Unit tests en `thread-page.component.spec.ts` cubriendo la matriz de permisos, validaciones, confirmación de borrado y actualización en vivo.
- **OUT**:
  - Edición o borrado de comentarios anidados (HU-C2.5).
  - Creación de publicaciones desde cero (HU-C2.2-T3).

## Reglas del UI Kit y UX (§6.1)

- Menú ⋮: `GenericDropdown` con `[iconOnly]="true"`, label descriptivo, items con texto limpio sin íconos.
- Modal de confirmación: `GenericConfirmModal` con `[destructive]="true"`, foco seguro en cancelar al abrir.
- Campos de edición: `GenericInput` para título y tags, `GenericTextarea` para cuerpo y motivo.
- Botones: directiva `genericButton` con variantes `primary`, `secondary` o `danger`.
- Todos los estilos con tokens de diseño (`--bg-*`, `--text-*`, `--space-*`, `--radius-*`, `--fs-*`).
- Soporte completo para combinaciones de tema (`light`/`dark`) y apariencia (`arcade`/`sober`).

## TDD Tasks (RED → GREEN)

- [x] T1: Modelos y métodos en `community.models.ts` y `community.service.ts` con tests unitarios en `community.service.spec.ts`.
- [x] T2: Claves de traducción i18n en `src/assets/i18n/es.json` y `en.json` validadas con `dictionaries.spec.ts`.
- [x] T3: Lógica de permisos y métodos de edición/borrado en `ThreadPageComponent` con pruebas en `thread-page.component.spec.ts`.
- [x] T4: Plantilla y estilos de `ThreadPageComponent` para el menú desplegable, edición en línea y modal de confirmación.
- [x] T5: Verificación de calidad y accesibilidad (`check:fast`, `ui:review`, vitest).
