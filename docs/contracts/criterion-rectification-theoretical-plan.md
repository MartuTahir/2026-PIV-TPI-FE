# Plan opcional para Teóricos: desglose por pregunta en la nota y en la rectificación

Estado: **propuesta para el equipo de Teóricos (G04)**. Es opcional y lo implementan ustedes si les sirve. No forma parte del plan de rectificación por criterio de Prácticos (`criterion-rectification-implementation-plan.md`), pero reutiliza lo que ese plan agrega en Motor.

Relevado sobre `develop` de `tpi-theoristcal-challenge` y `tpi-engine-challenge` el 2026-11-17.

## Qué se gana

Hoy Motor conoce solo la nota global de un intento teórico. Con este plan, Motor recibe el detalle por pregunta, tanto en la corrección como en cada rectificación, y entonces:

- **El alumno ve el detalle:** en la revisión del intento aparece el puntaje de cada pregunta, y después de una rectificación (HU126) ve qué pregunta cambió, no solo que cambió la nota.
- **El docente tiene el historial:** cada revisión muestra el detalle por pregunta, para revisar rectificaciones en lote o reclamos.
- **Hay un solo modelo en Motor:** Prácticos y Teóricos usan la misma forma de desglose, así que la vista de revisión y el reparto de XP funcionan igual para los dos.

## Lo que ya existe

**En Teóricos:**

- `GradeConsolidator` calcula la nota como `puntos obtenidos * 100 / puntos posibles`, a dos decimales y `HALF_UP`, a partir de `EvaluationItemEntity` (`points_obtained`, `points_assigned`).
- Rectificación por pregunta, individual y en lote (HU126: `POST /corrections/{id}`, `POST /corrections/bulk`). Después de cada cambio, `GradeRevisionService.confirm` sube `grade_revision`, guarda la auditoría en `grade_rectification` y publica `CHALLENGE_GRADE_RECTIFIED` en la outbox.
- `ChallengeCorrectedPayload` (primera nota) y `GradeRectifiedPayload` (rectificación) mandan solo la nota global.

**En Motor, después del plan de Prácticos:**

- `CHALLENGE_GRADE_RECTIFIED` acepta un `criteria` opcional, con nombres neutros, y Motor lo guarda por revisión en `attempt_grade_revision_criterion`.
- Motor recalcula la nota con los criterios y, si no coincide con la del origen, aplica la suya, deja `source_mismatch = true` y suma la métrica `grade.rectification.source_mismatch`.
- La revisión del intento expone `rectification.criteria` y `rectification.status`.
- En la primera versión, **Motor ignora `criteria` cuando el origen no es Prácticos**. Habilitarlo para Teóricos es parte de este plan.

## Cómo se mapea una pregunta a un criterio

Teóricos no tiene criterios con peso porcentual: tiene preguntas con puntos. Se traducen así, sin cambiar la nota:

| Campo de `criteria`           | Valor para una pregunta                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `criterion_id`                | `question_id` (`content_items.id`), como texto                                                                        |
| `label`                       | `Pregunta {question_number}` (`content_items.item_order`), sin texto de la consigna                                   |
| `weight` / `effective_weight` | `points_assigned * 100 / puntos posibles del intento`                                                                 |
| `score`                       | `points_obtained * 100 / points_assigned` (0 si `points_assigned` es 0)                                               |
| `contribution`                | `points_obtained * 100 / puntos posibles del intento`                                                                 |
| `minimum` / `minimum_met`     | `null`: los teóricos no tienen mínimos por pregunta                                                                   |
| `not_applicable`              | `true` para una pregunta anulada o con 0 puntos asignados                                                             |
| `source`                      | `DETERMINISTIC` para corrección automática (`graded_by = AUTO`), `NON_DETERMINISTIC` para corrección docente o con IA |

Con este mapeo, `Σ contribution` es la misma nota que da `GradeConsolidator`. Hay que acordar con Motor la precisión de los porcentajes intermedios, para que su recálculo dé exactamente la misma nota a dos decimales.

**Anonimato (CI-75):** el evento va a Motor, no al front, y ya lleva `attempt_id`. Los campos nuevos no agregan nada que identifique al alumno: `question_id` y `question_number` son iguales para todos los que respondieron esa pregunta. Lo que Motor muestre después respeta los permisos de lectura que ya tiene la revisión del intento.

## Cambios en Teóricos (tpi-theoristcal-challenge): nivel medio

1. **Armar el desglose.** Clase nueva, por ejemplo `QuestionBreakdown`, que a partir de los `EvaluationItemEntity` de una evaluación arma la lista de criterios con el mapeo de arriba. La usan los dos eventos.
2. **`ChallengeCorrectedPayload`:** sumar `criteria` opcional (`@JsonInclude(NON_NULL)`), con el desglose de la primera nota.
3. **`GradeRectifiedPayload`:** sumar `criteria` opcional con el desglose **completo** de la revisión, no solo de la pregunta rectificada. Se arma dentro de `GradeRevisionService.confirm`, en la misma transacción que la auditoría y la outbox.
4. **Rectificación en lote:** cada ítem que cambia la nota ya publica su propio evento (transacción `REQUIRES_NEW`). Cada evento lleva el desglose de su revisión; no hace falta agruparlos.
5. **Recálculo (HU53):** cuando un cambio de ponderación vuelve a consolidar la nota y publica una revisión, también manda el desglose. Las preguntas cortas con `teacher_score_fixed = true` mantienen su puntaje.
6. **Feature flag:** por ejemplo `app.events.question-breakdown.enabled`, prendido. Como en Prácticos, la PR queda en **draft** hasta que Motor tenga habilitado el origen Teóricos.
7. **Tests:**
   - `Σ contribution` es igual a la nota de `GradeConsolidator`, incluido el caso de redondeo en el límite.
   - Preguntas anuladas o con 0 puntos.
   - Rectificación en lote: cada evento lleva el desglose completo de su revisión.
   - Un evento sin flag sale igual que hoy.
8. **Docs:** `contrato-motor-rectificacion-v05.md` (o una v0.6), `hu54-rectificacion-de-notas.md` y `hu126-rectificar-respuestas-ya-corregidas.md`.

## Cambios en Motor (tpi-engine-challenge): nivel chico

Requiere que el plan de Prácticos ya esté desplegado.

1. **`ChallengeEventEnvelopes.rectification`:** aceptar `criteria` también cuando el origen es Teóricos.
2. **Primera nota de Teóricos:** leer `criteria` de su `CHALLENGE_CORRECTED` y guardarlo como desglose original (`attempt_criterion_score`), igual que hace hoy con Prácticos.
3. **Recálculo de Motor:** para Teóricos no hay mínimos, así que solo se compara la nota.
4. **Resultado parcial:** revisar el camino `holdsPartialResult` / `applyPartialRevision` de `AttemptGradeRectification`, que hoy aplica a intentos con preguntas sin corregir. Un desglose con preguntas pendientes tiene que dejar esas preguntas fuera de la nota, igual que `GradeConsolidator`.
5. **Tests:** un evento de Teóricos con y sin `criteria`, la nota de Motor igual a la del origen y un intento parcial.

## Cambios en el front (2026-PIV-TPI-FE): nivel medio, opcional

- La revisión del intento teórico muestra el detalle por pregunta desde `result.criteria` (original) y `rectification.criteria` (vigente), con "original → rectificado" en la pregunta que cambió.
- En la pantalla de rectificación de respuestas (`rectify-answers-page`) no cambia nada: se sigue rectificando por respuesta como hoy.

## Orden sugerido

1. Prácticos y Motor terminan el plan de rectificación por criterio, con la estructura en Motor desplegada.
2. Teóricos acuerda con Motor el mapeo y la precisión, y actualiza el contrato G04-Motor.
3. Motor habilita el origen Teóricos (cambio chico) y lo despliega.
4. Teóricos sale de draft y despliega.
5. El front suma el detalle por pregunta.

## Preguntas para el equipo de Teóricos

1. ¿Les sirve que el alumno vea el puntaje de cada pregunta en la revisión, o hay preguntas que no se deben mostrar (por ejemplo, para no revelar las respuestas correctas antes del cierre)?
2. ¿Qué etiqueta prefieren para la pregunta? La propuesta es "Pregunta N", sin el texto de la consigna.
3. ¿Una pregunta anulada debería aparecer como "no aplica" o no aparecer?
4. ¿El recálculo por cambio de ponderación (HU53) puede generar muchas revisiones seguidas? Si es así, conviene confirmar que el volumen de eventos con desglose no es un problema para la outbox.
