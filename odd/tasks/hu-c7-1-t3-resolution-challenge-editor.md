# HU-C7.1-T3 — Front: tipo resolución y selector de desafío en el editor

Rama `feature/hu-c7-1-t3-resolution-editor`, base `develop`. Tarea de Taiga: ref 9676 (HU #9671, G08 Sprint 03).

## 1. Objetivo y Contexto

Permitir la publicación de resoluciones de desafíos (`post_type=CHALLENGE_RESOLUTION`) además de preguntas (`post_type=QUESTION`) desde el editor de la comunidad de la cohorte.

El backend (implementado en HU-C7.1-T2) ya soporta y valida:

- `post_type`: `'QUESTION'` | `'CHALLENGE_RESOLUTION'`
- `challenge_id`: obligatorio cuando `post_type='CHALLENGE_RESOLUTION'`, nulo cuando es `'QUESTION'`
- Reglas de negocio del backend:
  - 422 `validation-failed`: `challenge_id` ausente o inválido en resoluciones
  - 422 `challenge-not-found`: el desafío no existe en el catálogo remoto
  - 422 `challenge-not-published`: el desafío existe pero no está en estado `PUBLISHED`
  - 403 `resolution-not-allowed-yet`: el alumno no ha cerrado su intento y no ha vencido el `due_date`
  - 409 `community-read-only`: la cohorte está archivada
  - 409 `forum-archived`: el foro destino está archivado

## 2. Decisiones de Diseño y Arquitectura

1. **Arquitectura Container / Presentational (Frontend Angular 22)**:
   - **`pages/post-editor-page`**: Smart Container component. Inyecta `CommunityService`, `CommunityStore`, `Router`, `ActivatedRoute`, `ToastService`, `I18nPort`. Maneja la carga de foros activos, la captura de query params (`forumId`, `type`), el envío del formulario a `CommunityService.createPost`, manejo de errores de API y navegación tras publicación exitosa.
   - **`ui/post-editor`**: Dumb Presentational component (`OnPush`).
     - Entradas: `forums = input.required<Forum[]>()`, `selectedForumId = input<string>()`, `initialType = input<PostType>('QUESTION')`, `loading = input(false)`, `serverError = input<string | null>(null)`.
     - Salidas: `submitted = output<CreatePostPayload>()`, `cancelled = output<void>()`.
     - Manejo de estado local puramente con Signals (`signal`, `computed`).
2. **Formulario Centrado (Estilo `user-create-page` de Admin)**:
   - Componentes `@2026-p4-fe/ui`:
     - Contenedor: `generic-card` centrado con ancho legible (`max-width: 48rem; margin: 0 auto;`).
     - Título: `generic-title [level]="1"`.
     - Selector de tipo: `generic-segmented` con opciones «Pregunta» (`QUESTION`) y «Resolución de desafío» (`CHALLENGE_RESOLUTION`).
     - Selector/campo de desafío: cuando el tipo es resolución, renderiza `generic-input` para `challenge_id` (UUID), con `label`, `placeholder`, `hint` y `error`.
     - Selector de foro: `generic-select` con los foros activos de la cohorte.
     - Título: `generic-input` (min 10, max 255 caracteres, `showCount`, `error`).
     - Cuerpo: Markdown editor con `generic-tabs` (Escribir / Vista previa) (`ui-kit#N`) y `generic-textarea` (min 1 carácteres no espacios, max 30000, `showCount`, `error`).
     - Etiquetas: `generic-input` con hint `"Entre 1 y 5, separadas por coma."` y lista de `generic-badge`s para previsualizar los tags agregados (`ui-kit#N`).
     - Acciones: `generic-button` variant `primary` (Publicar) y `ghost` (Cancelar).
3. **Manejo Reactivo de Errores (Validación al Enviar y Limpieza Dinámica)**:
   - Tras el primer intento de envío (`submitted = true`), los errores de campo y el banner superior de resumen se recalculan dinámicamente (`computed`) en base a los valores actuales.
   - En cuanto se corrigen todos los errores, el banner `<generic-callout tone="danger">` desaparece inmediatamente.
4. **Mapeo de Errores RFC 9457 / Backend**:
   - `describeCommunityFailure` en `community.errors.ts` extendido para soportar los nuevos slugs de la comunidad:
     - `resolution-not-allowed-yet`
     - `challenge-not-found`
     - `challenge-not-published`
     - `validation-failed`
5. **Internacionalización (i18n)**:
   - Claves añadidas simétricamente en `src/assets/i18n/es.json` y `en.json`.
6. **Rutas**:
   - Montado en `COMMUNITY_ROUTES`: ruta `new` bajo la comunidad de cohorte protegida por `communityAccessGuard`.

## 3. Matriz de Pruebas (SDD / TDD)

- **Unitarias (`post-editor.component.spec.ts`)**:
  - Renderizado inicial con tipo `QUESTION` por defecto.
  - Conmutación a tipo `CHALLENGE_RESOLUTION` muestra el campo de desafío.
  - Validación de título (<10 caracteres, >255 caracteres, solo espacios).
  - Validación de cuerpo (<1 carácter, >30000 caracteres, solo espacios).
  - Validación de tags (vacío -> error, >5 tags -> error, tags duplicados).
  - Validación de `challenge_id` en resoluciones (vacío o formato inválido -> error).
  - Validación de `challenge_id` no requerida en preguntas.
  - Envío bloqueado con formulario inválido: activa `submitted`, muestra callout de resumen y errores por campo.
  - Limpieza dinámica: al corregir los campos con error, el callout de resumen desaparece (RED -> GREEN).
  - Emisión de `submitted` con payload válido normalizado (tags limpios, postType, challengeId).
  - Emisión de `cancelled` al pulsar botón de cancelar.
  - Pestañas de Escribir / Vista previa para Markdown.
- **Unitarias (`post-editor-page.component.spec.ts`)**:
  - Carga de foros desde `CommunityStore` / `CommunityService`.
  - Envío exitoso llama a `CommunityService.createPost`, muestra toast de éxito y navega.
  - Manejo de error 403 `resolution-not-allowed-yet` con mensaje específico.
  - Manejo de error 422 `challenge-not-found` y `challenge-not-published`.
  - Manejo de error 409 `community-read-only`.
  - Cancelar navega de regreso a la comunidad.
- **Unitarias (`community.errors.spec.ts`)**:
  - Mapeo de slugs `resolution-not-allowed-yet`, `challenge-not-found`, `challenge-not-published`.
- **Integración (`community.service.spec.ts`)**:
  - Llamada HTTP `POST /community/forums/:forumId/posts` con payload camelCase convertido a snake_case en wire.
- **Regresión**:
  - Ejecución de `community-page.component.spec.ts`, `community.store.spec.ts`, `dictionaries.spec.ts`.

## 4. Quality Gates y Criterios de Aceptación

- [ ] UI Kit `@2026-p4-fe/ui`: uso exclusivo de componentes generic-* y tokens CSS (`--bg-*`, `--text-*`, `--space-*`). Sin controles nativos sin justificar ni colores hardcodeados.
- [ ] Tags `ui-kit#N` en los huecos documentados (editor markdown y campo de tags).
- [ ] Harness de calidad: `npm run check:fast`, `npm run check:tokens`, `npm run check:ui-kit`, `npm run lint:all`.
- [ ] `dictionaries.spec.ts` en verde con todas las claves en `es.json` y `en.json`.
- [ ] Todas las pruebas en verde sin `ng build`.
