# HU-C4.3-T2 (frontend) — Sello de Validación Docente y Acción en el Hilo (#9639)

## Contexto y Objetivo

En la plataforma gamificada de programación, los alumnos intercambian preguntas, respuestas y resoluciones en los foros comunitarios de cohorte. Para asegurar la calidad pedagógica y orientar a los estudiantes hacia las soluciones correctas según el criterio de la cátedra, los docentes deben poder certificar oficialmente respuestas y resoluciones mediante un sello distintivo («Validada por el docente»).

El objetivo de esta tarea es implementar la interacción visual y mutaciones HTTP para:

1. Exhibir el sello oficial de validación docente en el hilo de discusión tanto en respuestas (`ThreadAnswer`) como en publicaciones de tipo resolución de desafío (`CHALLENGE_RESOLUTION`).
2. Proveer las acciones «Validar» y «Quitar validación» para usuarios con permisos docentes contextuales (`can_validate_officially` / `canValidateOfficially`), respetando las restricciones de roles (ej. exclusión de `PROFESSOR_READ_ONLY`).
3. Asegurar la coexistencia armoniosa del sello docente con el sello de respuesta aceptada (`is_accepted` / `isAccepted`).

---

## Alcance (Scope)

### IN

- **Capa de Datos (`src/app/features/community/data-access/`):**
  - Métodos HTTP en `CommunityService` utilizando `HttpGenericService`:
    - `validatePost(postId: string): Observable<void>` (`POST /api/community/posts/{postId}/validation`)
    - `invalidatePost(postId: string): Observable<void>` (`DELETE /api/community/posts/{postId}/validation`)
    - `validateAnswer(answerId: string): Observable<void>` (`POST /api/community/answers/{answerId}/validation`)
    - `invalidateAnswer(answerId: string): Observable<void>` (`DELETE /api/community/answers/{answerId}/validation`)
  - Modelos de dominio (`community.models.ts`):
    - `isTeacherValidated: boolean` en `PostDetail` y `ThreadAnswer`.
    - Permiso `canValidateOfficially: boolean` en la matriz de permisos de cohorte D8 (`CohortPermissions`).
- **Componente Contenedor (`src/app/features/community/pages/thread-page/`):**
  - `ThreadPageComponent`:
    - Computed `canValidateOfficially`: verifica que el usuario autenticado posea `canValidateOfficially === true`, que la comunidad no esté en modo solo lectura y que el post no esté `LOCKED`.
    - Computed `canValidatePost`: verifica que el post sea de tipo `CHALLENGE_RESOLUTION` y que `canValidateOfficially` sea verdadero.
    - Señales de estado en vuelo: `isValidatingPost` (booleano) y `validatingAnswerIds` (`Set<string>`) para prevenir peticiones concurrentes y dobles clics.
    - Métodos `onToggleValidatePost()` y `onToggleValidateAnswer(answer)` con mutación optimista o actualización reactiva al completar la petición.
    - Método `resolveValidateError(error)` para mapeo de `ApiError` RFC 7807 (Problem Details):
      - 403 Forbidden / `access-denied` -> mensaje de permisos denegados.
      - 409 Conflict / `locked` -> mensaje de publicación bloqueada.
      - `community-read-only` -> mensaje de comunidad en solo lectura.
      - Fallback genérico a notificación de error.
- **Plantilla y Presentación (`thread-page.component.html`):**
  - **Sello en la cabecera del post:** `<generic-badge tone="primary" size="sm">` con icono `medal` y texto traducido `community.thread.teacherValidatedBadge` («Validada por el docente») cuando `p.isTeacherValidated === true`.
  - **Acción en el post:** Botón en la barra de acciones inferior (`thread-actions-bar`) con `<button genericButton variant="secondary" size="sm">` alternando dinámicamente entre «Validar» (`community.thread.validateOfficially`) y «Quitar validación» (`community.thread.unvalidateOfficially`) con iconos `medal` y `close`.
  - **Sello en cada respuesta:** `<generic-badge tone="primary" size="sm">` con icono `medal` en el bloque de insignias de la respuesta (`answer-badges`).
  - **Acción en cada respuesta:** Botón en el pie de la respuesta (`answer-actions-bar`) alineado a la derecha junto a la acción de aceptar solución cuando el usuario posee permisos docentes.
- **Internacionalización y Diccionarios (`src/assets/i18n/`):**
  - Claves agregadas y sincronizadas en `es.json` y `en.json`:
    - `community.thread.validateOfficially`: «Validar» / «Validate».
    - `community.thread.unvalidateOfficially`: «Quitar validación» / «Remove validation».
    - `community.thread.errors.validateFailed`: Mensaje de error amigable ante fallas del servidor.
- **Pruebas Automatizadas (Unit Tests con Vitest):**
  - Cobertura de métodos HTTP en `community.service.spec.ts`.
  - Cobertura integral de interacción, renderizado condicional, manejo de errores y guardas contra doble clic en `thread-page.component.spec.ts`.

### OUT

- Visualización del sello docente en las cards del feed general de la comunidad (según directiva explícita de UX §6, el sello se reserva exclusivamente para la vista del hilo detallado).
- Edición o validación de comentarios anidados de segundo nivel (HU-C2.5).

---

## Matriz de Permisos y Roles (D8)

| Rol / Condición                                  | `canValidateOfficially` | Puede Validar Respuestas  | Puede Validar Resoluciones |
| :----------------------------------------------- | :---------------------: | :-----------------------: | :------------------------: |
| **Docente (`PROFESSOR`)**                        |          ✅ Sí          |           ✅ Sí           |           ✅ Sí            |
| **Gestor (`GESTOR`)**                            |          ✅ Sí          |           ✅ Sí           |           ✅ Sí            |
| **Administrador (`ADMIN`)**                      |          ✅ Sí          |           ✅ Sí           |           ✅ Sí            |
| **Docente Solo Lectura (`PROFESSOR_READ_ONLY`)** |          ❌ No          |     ❌ No (HTTP 403)      |      ❌ No (HTTP 403)      |
| **Estudiante (`STUDENT`)**                       |          ❌ No          |     ❌ No (HTTP 403)      |      ❌ No (HTTP 403)      |
| **Cualquier rol en Post `LOCKED`**               |            —            | ❌ Deshabilitado / Oculto | ❌ Deshabilitado / Oculto  |
| **Cualquier rol en Comunidad `READ_ONLY`**       |            —            | ❌ Deshabilitado / Oculto | ❌ Deshabilitado / Oculto  |

---

## Especificaciones de UI y Cumplimiento de UI Kit (@2026-p4-fe/ui)

1. **Componentes Institucionales Oficiales:**
   - Todo componente o directiva visual proviene de la raíz del paquete `@2026-p4-fe/ui`:
     - `GenericBadge`: Para el sello visual.
     - `GenericButton` / `GenericButtonStyle` (`button[genericButton]`): Para las acciones de validación.
     - `GenericIcon`: Iconos vectoriales estándar del kit (`medal` y `close`).
2. **Tokens de Diseño y Paleta:**
   - **Tono del sello:** Se utiliza `tone="primary"` (azul/info institucional). El tono dorado (`gold`) se reserva exclusivamente para publicaciones destacadas («Destacada»).
   - **Variante de botón:** `variant="secondary"`, `size="sm"` para mantener consistencia con las acciones secundarias de moderación y aceptación.
   - Espaciados y tipografías gobernados estrictamente por tokens CSS (`--space-*`, `--fs-*`, `--font-*`). Sin estilos inline ni colores hexadecimales hardcodeados.
3. **Layout tipo Reddit:**
   - Cuerpo de texto arriba, barra de acciones y metadatos abajo.
   - Acciones principales y de gestión agrupadas en `.actions-right` con espaciado uniforme (`--space-2`).
4. **Accesibilidad (WCAG 2.2 AA):**
   - Contraste cromático verificado en modos Claro/Oscuro y Arcade/Sobrio.
   - Navegación completa por teclado con `:focus-visible` nativo del kit.
   - Lectores de pantalla: textos accesibles explícitos mediante pipes de traducción `t`.

---

## Escenarios BDD y Criterios de Aceptación (DoD)

### Escenario 1: Docente valida una respuesta

- **Dado:** Un usuario con rol `PROFESSOR` o permiso `canValidateOfficially` visualizando un hilo con una respuesta sin validar.
- **Cuando:** Presiona el botón «Validar» en la respuesta.
- **Entonces:**
  - Se ejecuta `POST /api/community/answers/{answerId}/validation`.
  - La respuesta se actualiza reactivamente mostrando el badge «Validada por el docente» (`tone="primary"`).
  - El botón conmuta su etiqueta a «Quitar validación».

### Escenario 2: Usuario sin permisos intenta validar

- **Dado:** Un usuario con rol `PROFESSOR_READ_ONLY` o `STUDENT`.
- **Cuando:** Visualiza el hilo.
- **Entonces:**
  - Los botones de validación docente no se renderizan en la interfaz.
  - Si se intentara invocar la acción programáticamente o por API, el backend responde con HTTP 403 Forbidden y el frontend captura el error mostrando la notificación traducida `accessDenied`.

### Escenario 3: Docente quita validación a una respuesta

- **Dado:** Un docente visualizando una respuesta previamente validada.
- **Cuando:** Presiona el botón «Quitar validación».
- **Entonces:**
  - Se ejecuta `DELETE /api/community/answers/{answerId}/validation`.
  - El sello docente desaparece de la respuesta.
  - El botón conmuta su etiqueta a «Validar».

### Escenario 4 (CA3): Coexistencia de solución aceptada y sello docente

- **Dado:** Una pregunta con una respuesta marcada como solución aceptada por el autor.
- **Cuando:** Un docente valida dicha respuesta oficialmente.
- **Entonces:**
  - La respuesta exhibe ambos sellos simultáneamente: «Respuesta aceptada» (`tone="success"`) y «Validada por el docente» (`tone="primary"`).
  - Si el usuario es docente y autor a la vez, se ofrecen ambas acciones de control de forma independiente y no excluyente.

### Escenario 5: Validación de resolución de desafío

- **Dado:** Un hilo sobre una publicación de tipo resolución de desafío (`CHALLENGE_RESOLUTION`).
- **Cuando:** El docente presiona «Validar» en el pie de la publicación principal.
- **Entonces:**
  - Se ejecuta `POST /api/community/posts/{postId}/validation`.
  - La cabecera del post despliega el badge «Validada por el docente» junto al estado general.
  - La acción en el pie cambia a «Quitar validación».

---

## Verificación Local y Calidad

- `npm run check:fast`: Ejecución limpia de ESLint, Stylelint, Prettier y chequeo de UI kit.
- `npm run check:tokens`: Verificación de ausencia de colores, tamaños o fuentes literales.
- `npm run check:ui-kit`: Verificación de ausencia de controles nativos no permitidos.
- `npm run ui:review -- community`: 0 bloqueantes de interfaz.
- `npm test`: Suite de pruebas unitarias pasando al 100%.
