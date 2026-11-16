# Handoff: las explicaciones de la corrección no llegan en el idioma de la pantalla

Fecha: 2026-11-16 · Pantalla: `/o/tup/attempts/<id>/review` (Revisión del intento) · Rama FE: `feature/practical-review-xp-breakdown`

**Decisión tomada: camino simple.** El LLM genera la explicación **en el idioma activo del alumno al cerrar el intento**. No se agrega traductor. Ver "Fuera de alcance" para lo que queda diferido.

## Qué se ve

Con la UI en español, el texto de "Qué encontramos" de un criterio (por ejemplo "Comentarios útiles") llega en inglés:

> The solution places its most valuable comment on the deliberately broken service method, explaining that the prefix is ignored on purpose…

Es la explicación que escribe el evaluador LLM por cada criterio. El resto de la pantalla (etiquetas, hallazgos determinísticos, números) sí está en el idioma elegido.

Un segundo síntoma, **sin causa confirmada**: del resto de los criterios no llega una explicación visible. Ver "Pendiente de diagnóstico".

## Qué ya funciona (no hay que tocarlo)

- El front manda `Accept-Language` con el idioma activo en `GET /engine-challenge/attempts/{id}/review` y vuelve a pedir la revisión al cambiar de idioma (`src/app/features/challenges/practical-review/data-access/attempt-feedback.service.ts`, `review()`).
- Motor reenvía ese `Accept-Language` a Practical (`GatewayPracticalCorrectionClient`, `AttemptFeedbackQuery`).
- Los hallazgos **determinísticos** de Practical sí se localizan (`src/main/resources/feedback-messages_es.properties` y `_en.properties`). El contrato del front ya lo dice: "Localized by the back with `Accept-Language`; legacy items keep their stored language".

Lo que no se localiza es el texto **generado por el LLM**: se guarda tal como salió y se devuelve tal cual.

## Causa raíz (verificada en el código)

1. **El prompt no pide ningún idioma.** `tpi-practical-challenge` → `engine/rubric/inference/GradingPromptRenderer.java`: las reglas fijas (`RULES_HEAD`, `RULES_SANDBOX`, `RULES_QUALITY`, `RULES_SCORE`, `RULES_FORMAT`) están en inglés y piden "concise, actionable feedback for each criterion" y "a concise summary", sin decir en qué idioma. El único `language` del input es el lenguaje de programación de la entrega (`submission.language`). El modelo responde en inglés porque el prompt está en inglés.
2. **La corrección es asíncrona y no sabe quién la va a leer.** Se genera al cerrar el intento, sin request HTTP del alumno, así que no hay `Accept-Language` en el momento de generar. Además **el idioma del usuario vive solo en el navegador**: `localStorage['tpi.lang']` (`src/app/core/i18n/lang-preference.ts`) más el idioma por defecto de la plataforma (SYS-01). No hay un idioma guardado en el servidor por usuario.
3. **El texto se guarda y se copia.**
   - Practical lo publica en `GradingFeedbackResponse.Content.criteria[].feedback` (`assessment/review/web/dto/GradingFeedbackResponse.java`, `GET …/code-reviews/published`) sin ninguna marca de idioma.
   - Motor lo lee del evento de corrección (`CorrectionCriteriaReader`, campo `feedback`) y lo persiste en `CriterionScore.feedback` (`attempts/model/CriterionScore.java`, `AttemptFactTransitions`). El front lo recibe como `result.criteria[].feedback` (`AttemptCriterionResponse`). Es una copia congelada en el idioma de generación.
4. **El prompt de plataforma está aprobado por texto exacto.** `GradingPromptRenderer` documenta que las piezas "must always join back into the same characters" porque las aprobaciones se dieron sobre ese texto (migración `V87__llm_grading_prompt_approvals.sql`). Cambiar el texto obliga a una versión nueva de plantilla y una aprobación nueva (hoy `practical-grading-v4`).

Aparte: las **etiquetas y descripciones** de los criterios (`llm-grading-rubric/criteria`) las escribe el docente en su idioma. No son un bug de traducción, pero se verán en ese idioma para todos.

## Qué se va a hacer

El texto sale bien una sola vez, en el idioma del alumno **cuando se cierra el intento**. Si el alumno cambia el idioma de la pantalla después, esa explicación no cambia (ver "Fuera de alcance").

### 1. `tpi-practical-challenge` (principal, alcanza con este para el arreglo)

- **Capturar el idioma al cerrar.** Guardar en el intento un `feedback_language` (`es` | `en` | `pt`) tomado, en este orden, de: `Accept-Language` del request que entrega o cierra el intento → idioma por defecto de la plataforma (SYS-01) si no vino ninguno. Columna nueva y migración.
- **Pedirle al modelo ese idioma.** Agregar una regla **fija** (parte del contrato con el modelo, no editable por el docente), del estilo "Write every criterion feedback, the summary and every code comment in {{language}}", y pasar el idioma en el JSON de entrada. Implica:
  - versión nueva de plantilla (`practical-grading-v5`);
  - aprobación nueva del texto (migración tipo V87);
  - revisar que `GradingModelOutputReader` no rechace el nuevo contrato.
- **Exponer el idioma.** Agregar `language` a `GradingFeedbackResponse` y a `CorrectedCriterion` (evento a Motor). No cambia lo que ve el alumno; sirve para que los consumidores sepan en qué idioma está el texto y para el aviso del front.

### 2. `tpi-engine-challenge` (Motor, cambio chico)

- Persistir el `language` que llega junto con el feedback (`CriterionScore.feedback`) y devolverlo en `result.criteria[]`. Para el arreglo principal **no es obligatorio** (el texto ya llega en el idioma correcto); solo hace falta para el aviso del front.
- Revisar que todos los caminos de composición sigan reenviando `Accept-Language`.

### 3. Front (`2026-PIV-TPI-FE`)

Nada bloqueante. Cuando el backend exponga `language`, se puede mostrar un aviso discreto si el texto está en otro idioma que la pantalla (ejemplo: "Explicación en inglés"). Los textos viejos (sin `language`) siguen mostrándose como llegan.

### Orden sugerido

1. Practical: columna `feedback_language`, regla de idioma en el prompt y plantilla nueva con su aprobación. Con esto solo ya llegan bien los intentos nuevos.
2. Practical: exponer `language` en el feedback y en el evento.
3. Motor: persistir y devolver `language`.
4. Front: aviso opcional.

## Fuera de alcance (diferido a propósito)

- **Traductor al leer.** Traducir cuando el idioma de la pantalla no coincide con el de generación necesita una función LLM de traducción en el gateway, caché por `(feedback, revisión, idioma)`, resolver la copia congelada de Motor y decidir qué hacer con los textos editados por un docente (`teacher_modified`). Es un refactor bastante mayor. Si más adelante hace falta, el campo `language` de este plan es justo lo que necesita para saber cuándo traducir.
- **Idioma por usuario en el servidor.** Guardar la preferencia en el perfil para no depender del header. No se necesita para este camino.
- **Intentos ya corregidos.** Quedan con la explicación en inglés. Regenerarlos o traducirlos en una migración es una decisión aparte.

## Pendiente de diagnóstico: criterios sin explicación

El backend exige una explicación por criterio: `GradingModelOutputReader` rechaza la respuesta si `criteria.size()` no coincide con los criterios de la rúbrica y valida un largo mínimo de texto. Por eso la ausencia en pantalla **no** parece venir del modelo. Hipótesis sin confirmar:

- Los ids del resultado de Motor (`result.criteria[].criterion_id`) no coinciden con los de la publicación (`grading_feedback.published.content.criteria[].criterion_id`), y el front une por id.
- Las filas son **dimensiones del motor** (Correctitud, Estilo…), que no llevan explicación del LLM.

Para cerrarlo hacen falta las dos respuestas reales de un intento afectado:
`GET /engine-challenge/attempts/{id}/review` y `GET /practical-challenge/assessment/attempts/{id}/code-reviews/published`.

## Criterio de aceptación

- Con la UI en español al entregar, un intento **nuevo** muestra en español la explicación de cada criterio y el resumen.
- Con la UI en inglés al entregar, uno nuevo los muestra en inglés (y en portugués con `pt`).
- Sin `Accept-Language` en el cierre, la explicación sale en el idioma por defecto de la plataforma.
- Un intento viejo sigue funcionando y se muestra como estaba.
- La respuesta incluye `language` en el feedback publicado y en `result.criteria[]`.

## Referencias

| Dónde                                                                                                                               | Qué                                    |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `tpi-practical-challenge/…/engine/rubric/inference/GradingPromptRenderer.java` (reglas `RULES_*`, plantilla `practical-grading-v4`) | prompt sin idioma de salida            |
| `…/engine/rubric/inference/GradingModelOutputReader.java:77`                                                                        | exige una entrada por criterio         |
| `…/assessment/review/web/dto/GradingFeedbackResponse.java`                                                                          | feedback publicado, sin `language`     |
| `…/events/kafka/CorrectedCriterion.java`, `MotorCorrectionPublisher.java`                                                           | evento a Motor, sin `language`         |
| `…/db/migration/V87__llm_grading_prompt_approvals.sql`                                                                              | aprobación por texto exacto del prompt |
| `tpi-engine-challenge/…/attempts/integration/CorrectionCriteriaReader.java`, `attempts/model/CriterionScore.java`                   | copia del feedback en Motor            |
| `tpi-engine-challenge/…/shared/api/attempts/AttemptCriterionResponse.java`                                                          | `feedback` que llega al front          |
| `2026-PIV-TPI-FE/src/app/core/i18n/lang-preference.ts`                                                                              | idioma solo en `localStorage`          |
| `2026-PIV-TPI-FE/src/app/features/challenges/practical-review/data-access/attempt-feedback.service.ts`                              | el front manda `Accept-Language`       |
