# HU-C2.5-T2 (frontend) — Comentarios bajo pregunta y respuestas, alta y borrado (#9613)

## Objetivo

Mostrar y escribir comentarios bajo la pregunta y bajo cada respuesta del hilo (`ThreadPageComponent`), y permitir que el autor borre su propio comentario con confirmación en la página.

## Contrato real del backend (tpi-community `develop`, PR 58 / HU-C2.5-T1)

- `POST /api/community/posts/{postId}/comments` y `POST /api/community/answers/{answerId}/comments`, body `{ content_text }` (1..1000), responde `201` con `PostCommentResponse`.
- `DELETE /api/community/comments/{commentId}` responde `204`. Solo el autor puede borrar (ni el staff); la comunidad no puede estar en solo lectura.
- `PostCommentResponse`: `id`, `cohort_id`, `post_id`, `answer_id`, `author_user_id`, `author`, `content_text`, `is_hidden`, `is_deleted`, `created_at`. `content_text` llega `null` si el comentario está borrado u oculto para quien lo mira.
- Comentar exige el permiso `REPLY` (`can_reply`) y que la publicación no esté `LOCKED` (409).
- El hilo (`GET /posts/{id}`) ya trae `comments` del post y `comments` anidados en cada respuesta.

### Edición del comentario propio (`PATCH /api/community/comments/{commentId}`, PR #3077)

- Body `{ content_text, content_format? }`: `content_text` de 1 a 1000 caracteres, sin caracteres NUL; `content_format` opcional y solo `MARKDOWN`. El front siempre manda `MARKDOWN`.
- Responde `200` con `PostCommentResponse` más `editable_until`. **No trae `attachments` ni `content_format`**: el front conserva los adjuntos que ya mostraba y toma el formato como `MARKDOWN`.
- Errores:
  - `403` si quien edita no es el autor; ni el staff edita comentarios ajenos.
  - `404` si el comentario no existe, está borrado o cuelga de una respuesta borrada.
  - `409` si moderación ocultó el comentario o su respuesta, si la publicación está `LOCKED` o si el foro está archivado.
  - `409` con `code: COMMUNITY_EDIT_WINDOW_EXPIRED` (y `minutes`) si venció la ventana de edición (`app.edit-window-minutes`, `0` = sin límite).
  - `422` si falla la validación del body.
  - Solo lectura de la comunidad: `community-read-only`.
- Mandar el mismo texto no crea una revisión ni cambia nada.

## Alcance

- **IN**
  - `community.models.ts`: `PostComment` alineado al contrato (`contentText`, `isHidden`, `isDeleted`, `postId`, `answerId`, `createdAt`), `CreateCommentRequest`.
  - `community.service.ts`: `commentPost`, `commentAnswer`, `deleteComment`.
  - `ui/comment-button`: botón de ícono con contador y `GenericTooltip` (fila de acciones, abajo a la izquierda).
  - `ui/comment-thread`: lista compacta con sangría y superficie sutil (sin borde izquierdo de color), campo `GenericTextarea` (`showCount`, `maxLength` 1000) con errores que se recalculan tras el primer envío, borrar propio como botón de ícono con tooltip, «Comentario eliminado».
  - `ThreadPageComponent`: estado del compositor por destino (pregunta / respuesta), alta con actualización local, borrado con confirmación en línea (`.comment-confirm`, sin modal), foco de vuelta al botón.
  - i18n `community.thread.comments.*` en `es.json` y `en.json`.
- **OUT**
  - Reportar un comentario: pertenece al flujo de reportes (HU-C6.1), todavía sin UI en el hilo.
  - Moderar (ocultar/restaurar) comentarios.
  - Edición de comentarios en esta HU: se agregó después, en el PR #3077 (contrato arriba).

## Reglas del UI kit y UX

- Solo `@2026-p4-fe/ui` y tokens; sin controles nativos fuera de `genericButton`.
- Comentar y borrar: botones de ícono con `GenericTooltip` y nombre accesible traducido.
- Confirmación de borrado: en línea, dentro del mismo comentario (`GenericButton` Cancelar y Eliminar, `GenericCallout` para los errores); sin modal por pedido del profesor.
- Error de alta: `GenericCallout tone="danger"` junto al campo; el interceptor no repite el toast (`SKIP_ERROR_TOAST`).
- Mismos ajustes claro/oscuro y arcade/sobrio por tokens.

## TDD (RED → GREEN)

- [ ] T1: specs del servicio (URL, body, contexto) y modelos.
- [ ] T2: specs de `comment-button` y `comment-thread` (errores recalculados tras el primer envío, «Comentario eliminado», borrar solo propio).
- [ ] T3: specs de la página (abrir/cerrar compositor, alta, contador, borrado con confirmación, bloqueo por `LOCKED`/solo lectura/permiso).
- [ ] T4: i18n es/en (`dictionaries.spec.ts`).
- [ ] T5: verificación (`check:fast`, `ui:review`, vitest).
