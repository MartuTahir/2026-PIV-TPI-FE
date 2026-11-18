# Plan de implementación: rectificación por criterio

Estado: **plan de trabajo** para acordar con Prácticos, Motor y Accounting. Acompaña a `proposed-criterion-rectification.md` y corrige dos puntos de esa propuesta con lo que hay hoy en `develop` (ver "Cambios respecto de la propuesta").

Relevado sobre `origin/develop` de cada repo el 2026-11-17:

| Repo                                | Commit       |
| ----------------------------------- | ------------ |
| tpi-practical-challenge (Prácticos) | `c08729537`  |
| tpi-engine-challenge (Motor)        | `cd462bc54`  |
| tpi-accounting (Accounting)         | `2f072bfd`   |
| 2026-PIV-TPI-FE (front)             | `3900fb4442` |

## Resumen

| Repo       | Nivel     | Qué cambia                                                                                                                                            |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prácticos  | **Alto**  | Recibe la rectificación por criterio o por dimensión, recalcula la nota y los mínimos, guarda los criterios de cada revisión y los manda en el evento |
| Motor      | **Alto**  | Lee los criterios o dimensiones de la revisión, los guarda por revisión, recalcula la XP con ellos y los muestra en la revisión                       |
| Accounting | **Chico** | Ningún cambio de lógica: verificación del flujo actual                                                                                                |
| Front      | **Medio** | Reemplaza la vista previa local por la rectificación real y muestra sus estados                                                                       |

## Lo que ya existe y se reutiliza

- **Prácticos** tiene el ajuste de nota global del docente:
  - `POST /assessment/attempts/{attemptId}/grade-adjustments` (`GradeAdjustmentController`), con `CreateGradeAdjustmentRequest(quality, reason, code_review_id, minimums_waived)`.
  - Guarda cada revisión en `attempt_grade_adjustments` (V59): inmutable, `grade_revision >= 2`, `origin` en `MANUAL | RECALCULATION | RETEST | INTEGRITY` (V207).
  - Controla la revisión esperada (`AttemptGradeAdjustmentService.adjustIfCurrent`) y publica `CHALLENGE_GRADE_RECTIFIED` v1 por el outbox (`GradeRectifiedPayload`).
- **Prácticos** ya manda los criterios originales a Motor en `CHALLENGE_CORRECTED` (`ChallengeCorrectedPayload.criteria`, `CorrectedCriterion`). Motor recalcula la nota como la suma de `score * weight / 100`, redondeando una sola vez a dos decimales, mitad hacia arriba.
- **Motor** consume `CHALLENGE_GRADE_RECTIFIED` (`ChallengeEventEnvelopes.rectification` → `GradeRectificationFact` → `AttemptGradeRectification.apply`):
  - Guarda la revisión en `attempt_grade_revision`, con estados `APPLIED | PENDING | SUPERSEDED | CONFLICT`.
  - Recalcula nota, veredicto, monedas y XP (`AttemptOutcomeCalculator`).
  - Avisa a Accounting con `CHALLENGE_RESULT_RECTIFIED` (`AttemptResultPropagationRecorder`, con `target_coins`).
- **Monedas fijas por aprobar.** `AttemptRewardRules.coins` en Motor da 0 si no aprobó, o si el intento es de recuperación o de tipo LLM. Si aprobó, da un monto fijo (el del desafío o el del curso según obligatorio u opcional), más el boost del ítem. La nota no influye.
- **Accounting** (`ChallengeResultRectifier.coinsDelta`) solo mueve monedas cuando cambia el veredicto, y ajusta al `target_coins` de Motor. Las vidas y los escudos se ajustan con las reglas que ya tiene.
- **Front:**
  - `CodeReviewService` ya llama a `grade-adjustments` y al borrador de devolución (`criterion_feedback`).
  - `ResultBreakdownComponent` ya tiene la vista previa local (`teacherPreview`, `previewNumbers`): edita la contribución y calcula `score = contribución / peso × 100`.

## Cambios respecto de la propuesta

1. **La nota rectificada va por `grade-adjustments`, no por el borrador de devolución.** El borrador es solo de texto y lo dice el código: `EditGradingFeedbackRequest.rejectUnknown` rechaza cualquier campo de puntaje o peso. `grade-adjustments` ya resuelve lo difícil: revisión inmutable, motivo, control de concurrencia, outbox y entrega a Motor. El texto de cada criterio sigue yendo por el borrador.
2. **Accounting no se toca.** Las monedas no dependen de la nota, así que la pregunta de "mismo veredicto, otras monedas" no aplica.
3. **Hay que mandar el cumplimiento de mínimos de cada revisión.** Hoy Motor usa el dato original `required_minimums_met` más una dispensa por revisión (`minimums_waived`). Si el docente sube un criterio por encima de su mínimo, el resultado tiene que pasar a cumplir, y hoy eso no se puede expresar.

## Redondeo (decidido)

Se mantiene igual que hoy; no se agrega ninguna regla:

1. **Prácticos** calcula la nota de la revisión como hoy calcula la de la corrección: suma de `score * effective_weight / 100`, redondeada una vez a dos decimales, mitad hacia arriba.
2. **Motor** aplica a esa nota la configuración del desafío, igual que con cualquier otra nota: `ChallengeSettings.scoreRounding` (`HALF_UP` por defecto, `DOWN` o `NONE`, en `AttemptRewardRules.roundedScore`), y después compara con el umbral según `thresholdInclusive`.

Así, un desafío configurado para redondear al entero hacia arriba redondea igual una nota rectificada por criterio que una corregida automáticamente. La vista previa del front muestra la nota con la misma regla del desafío que ya usa para el resultado.

## Contrato acordado (a validar entre equipos)

### HTTP de Prácticos (aditivo)

`POST .../grade-adjustments` acepta un `criteria` opcional:

```json
{
  "reason": "Revisé la consigna 2: el caso borde estaba bien resuelto.",
  "criteria": [{ "criterion_id": "correctness", "score": 75 }],
  "code_review_id": null,
  "minimums_waived": false
}
```

- Sin `criteria`, el comportamiento es el de hoy (nota global).
- Con `criteria`:
  - `quality` tiene que venir vacío: Prácticos la calcula. Si viene, se rechaza para no tener dos fuentes de verdad.
  - Cada entrada es un cambio parcial: los criterios que no vienen conservan su valor vigente.
  - El `reason` es obligatorio y no se reemplaza por el texto estándar.
  - `expected_revision` en el cuerpo es obligatorio: la revisión sobre la que el docente editó. Si ya no es la vigente, responde `409` (ver la decisión 3).
- Errores `problem+json` nuevos, con `errors[].field` y `params`, para sumar a `PracticalErrorCode`:
  - `GRADE_ADJUSTMENT_CRITERION_UNKNOWN`
  - `GRADE_ADJUSTMENT_CRITERION_NOT_EDITABLE` (peso 0 o no aplica; los determinísticos sí se pueden editar, ver la decisión 1)
  - `GRADE_ADJUSTMENT_SCORE_OUT_OF_RANGE` (el logro tiene que estar entre 0 y 100)
  - `GRADE_ADJUSTMENT_SCORE_PRECISION` (más de dos decimales)
  - `GRADE_ADJUSTMENT_CRITERIA_UNAVAILABLE` (el intento no tiene criterios congelados)
  - `GRADE_ADJUSTMENT_STALE_REVISION` (ya existe un conflicto equivalente: reutilizarlo si coincide)

### Evento `CHALLENGE_GRADE_RECTIFIED` (aditivo, v1)

Campos nuevos, opcionales y solo para Prácticos:

```json
{
  "criteria": [
    {
      "criterion_id": "correctness",
      "label": "Correctitud",
      "weight": 30.0,
      "effective_weight": 30.0,
      "score": 75.0,
      "contribution": 22.5,
      "minimum": 60.0,
      "minimum_met": true,
      "not_applicable": false,
      "source": "NON_DETERMINISTIC"
    }
  ],
  "required_minimums_met": true
}
```

- `criteria` trae **todos** los criterios aplicables de la revisión, no solo los editados. Usa los mismos nombres que `CorrectedCriterion` y la tabla `attempt_criterion_score` de Motor.
- `quality` y `required_minimums_met` siguen viniendo con el cálculo de Prácticos, pero **Motor manda**: los recalcula con `criteria` y, si no coinciden, aplica su propio cálculo (ver la decisión 2).
- Si falta `required_minimums_met`, se mantiene el comportamiento actual.
- Teóricos usa el mismo evento (contrato G04) y no manda estos campos. En esta primera versión Motor solo los procesa cuando el origen es Prácticos. Que Teóricos los adopte queda fuera de este plan (ver `criterion-rectification-theoretical-plan.md`).

### Respuesta de Motor (aditiva)

`AttemptRectificationSummaryResponse` (`rectification` en el resultado del intento) suma:

- `criteria`: los criterios de la revisión vigente, con la misma forma que `AttemptCriterionResponse`. `result.criteria` sigue siendo el desglose original.
- `status`: estado de la revisión recibida con mayor `source_revision` (`PENDING | APPLIED | CONFLICT`), para que el front muestre si la rectificación ya está aplicada. Una revisión vieja que llega tarde (`SUPERSEDED`) no lo pisa.
- `required_minimums_met`: cumplimiento de mínimos que produjo el veredicto vigente, o `null` si sigue valiendo el original. `result.required_minimums_met` sigue siendo el original del intento.
- Si llegaron revisiones pero ninguna está aplicada, `rectification` describe el resultado original (`result_revision = 1`, `source_revision = 1`, `source_quality` y `rectified_at` en `null`, `criteria` vacío) con el `status` de la recibida. Si no llegó ninguna, `rectification` sigue en `null`.

## Prácticos (tpi-practical-challenge): nivel alto

### 1. Base de datos

Migración nueva (el número se toma al implementar: `develop` va por V209 y `feature/ai-grading-never-stuck` ya ocupa V209 y V210):

```sql
CREATE TABLE attempt_grade_adjustment_criteria (
    adjustment_id    uuid NOT NULL REFERENCES attempt_grade_adjustments (id),
    criterion_id     varchar(64) NOT NULL,
    label            text,
    weight           numeric(7,4) NOT NULL,
    effective_weight numeric(7,4) NOT NULL,
    score            numeric(7,4) NOT NULL CHECK (score BETWEEN 0 AND 100),
    contribution     numeric(7,4) NOT NULL,
    minimum          numeric(7,4),
    minimum_met      boolean,
    not_applicable   boolean NOT NULL DEFAULT false,
    edited           boolean NOT NULL,      -- true only for the criteria the professor changed
    source           varchar(32),
    PRIMARY KEY (adjustment_id, criterion_id)
);
ALTER TABLE attempt_grade_adjustments ADD COLUMN required_minimums_met boolean;
ALTER TABLE attempt_grade_adjustments ADD COLUMN criteria_revision boolean NOT NULL DEFAULT false;
```

- Las filas son inmutables: extender `reject_grade_adjustment_mutation()` o agregar un trigger igual para la tabla nueva.
- Sumar el origen `CRITERIA` a `ck_attempt_grade_adjustments_origin`, o mantener `MANUAL` y usar `criteria_revision` (decidir uno de los dos).

### 2. Dominio y servicio

- **`CreateGradeAdjustmentRequest`:** agregar `List<CriterionEdit> criteria` (`criterion_id`, `score`), `List<DimensionEdit> dimensions` (`dimension`, `score`) y `Integer expectedRevision` (`expected_revision`).
- **`GradeAdjustmentController.adjust`:** si viene `criteria`, exige `expected_revision` y llama a `adjustIfCurrent(..., expectedRevision)`, que ya existe y ya detecta la revisión desactualizada. Sin `criteria`, sigue llamando a `adjust` como hoy.
- **`AttemptGradeAdjustmentService`:** nuevo camino `adjustCriteria(attemptId, professorId, CriteriaCommand, expectedRevision)`, montado sobre `adjustIfCurrent`.
  1. **Base vigente:** los criterios de la última revisión con criterios o, si no hay, los originales que se anunciaron a Motor. Reutilizar lo que arma `MotorCorrectionPublisher.planCriteria` y `AnnouncedPlanWeights`; no recalcular pesos.
  2. **Validación de cada edición:**
     - El criterio existe, es aplicable y tiene `effective_weight > 0`.
     - `0 <= score <= 100`.
     - El logro tiene como máximo dos decimales y no hay criterios repetidos.
  3. **Contribución:** el pedido trae el logro (`score`) y Prácticos calcula `contribution = score * effective_weight / 100`, en `BigDecimal`, con la misma precisión que ya usa `CorrectedCriterion`. No se agrega ningún redondeo nuevo (ver "Redondeo"). El front puede editar el logro o el aporte, pero siempre manda el logro (decisión 6).
  4. **Nota:** `quality = Σ score * effective_weight / 100`, redondeada una sola vez a dos decimales, mitad hacia arriba. Es exactamente la cuenta que Motor ya hace con `CHALLENGE_CORRECTED`. Ese cálculo vive en una clase testeada, por ejemplo `CriterionGradeMath`.
  5. **Mínimos:** `minimum_met` de cada criterio y `required_minimums_met` de la revisión, con la misma regla de `GradingPlanCalculator`: falla un criterio aplicable con mínimo y `score < minimum`. Bajar un criterio por debajo de su mínimo **está permitido** (el docente lo confirma en el front); Prácticos no lo rechaza.
  6. **Persistencia:** guarda la revisión y sus criterios en la misma transacción y llama al `events.publishGradeRectified` existente, con el payload extendido.
- **`GradeRectifiedPayload`:** sumar `criteria` (lista de `CorrectedCriterion` extendido o un record nuevo `RectifiedCriterion`) y `required_minimums_met`, los dos con `@JsonInclude(NON_NULL)` para que un ajuste global salga igual que hoy.
- **Feature flag:** `app.grade-adjustments.criteria.enabled`, **prendido por defecto**. Sirve para apagar la función rápido si algo falla en producción, no para coordinar el despliegue. Con el flag apagado, `criteria` responde con un error de capacidad no disponible.
- **La PR de Prácticos queda en draft** hasta que la de Motor esté mergeada y desplegada. Como el flag viene prendido, esa es la única barrera para que Prácticos no mande criterios a un Motor que todavía no los entiende (ver "Orden de despliegue").
- **Lectura:** `GET .../grade-adjustments` (`GradeAdjustmentListResponse`) devuelve los criterios de cada revisión, para el historial del docente.
- **Recalculación masiva** (`GradingRecalculation*`): si un intento tiene una revisión por criterio, el origen `RECALCULATION` tiene que respetarla igual que respeta hoy una nota manual (conflicto que decide el docente). Revisar `GradingRecalculationItemEntity` y su resolución.

### 3. Texto de los criterios

No cambia: sigue en el borrador (`PATCH .../grading-feedback/draft` con `criterion_feedback`) y se publica aparte. El front publica primero la nota y después el texto, o al revés. Las dos cosas son independientes y cada una tiene su propio control de concurrencia.

### 4. Tests

- **Cálculo:** de logro a contribución y nota, en los bordes (0, peso exacto, decimales en el límite), y que la nota coincida con la cuenta de Motor.
- **Validaciones:** cada código de error.
- **Mínimos:** un criterio que pasa a cumplir y uno que deja de cumplir.
- **Concurrencia:** revisión desactualizada (dos docentes).
- **Idempotencia del outbox:** reintento con el mismo `audit_id`.
- **Compatibilidad:** un ajuste global sin `criteria` produce el mismo JSON que hoy.
- **Inmutabilidad:** un trigger que rechaza un `UPDATE` sobre los criterios.

### 5. Docs y contrato

`docs/api_doc/swagger.json`, la documentación de grade adjustments, el contrato del evento (AsyncAPI o `eventos-bus.md`) y el `CHANGELOG.md`.

## Motor (tpi-engine-challenge): nivel alto

### 1. Lectura del evento

- **`ChallengeEventEnvelopes.rectification`:** leer `criteria` y `required_minimums_met` si vienen. Validar la forma: tipos, criterios no repetidos y `score` entre 0 y 100. Un payload con forma inválida es el único caso de `CONFLICT` nuevo.
- **`GradeRectificationFact`:** sumar `List<RectifiedCriterion> criteria` (nullable) y `Boolean requiredMinimumsMet` (nullable).
- **Origen:** acepta criterios solo cuando el origen es `PRACTICAL`. Si llegan desde otro origen, se ignoran y se registra un warning. Teóricos queda fuera de este plan.

### 2. Persistencia por revisión

Hoy `attempt_criterion_score` tiene clave única `(attempt_id, criterion_id)` y guarda solo el original. Migración nueva (después de V144):

```sql
CREATE TABLE attempt_grade_revision_criterion (
    revision_id      uuid NOT NULL REFERENCES attempt_grade_revision (id),
    criterion_id     varchar(...) NOT NULL,
    label            text,
    weight           numeric NOT NULL,
    effective_weight numeric,
    score            numeric NOT NULL,
    contribution     numeric NOT NULL,
    minimum          numeric,
    minimum_met      boolean,
    not_applicable   boolean NOT NULL,
    source           varchar(...),
    PRIMARY KEY (revision_id, criterion_id)
);
ALTER TABLE attempt_grade_revision ADD COLUMN required_minimums_met boolean;
-- Motor's own calculation diverged from the source's: both are kept for audit.
ALTER TABLE attempt_grade_revision ADD COLUMN source_mismatch boolean NOT NULL DEFAULT false;
ALTER TABLE attempt_grade_revision ADD COLUMN source_minimums_met boolean;
```

- Se guarda en la misma transacción que la revisión (`AttemptGradeRectification.received`).
- `sameContent` también compara los criterios: el mismo `audit_id` con otros criterios es `CONFLICT`.

### 3. Cálculo

- **`AttemptGradeRectification.applyRevision`:** hoy toma `shares = experienceBreakdowns.sharesOf(attemptId)`, que son las contribuciones originales. Si la revisión trae criterios, los `shares` salen de esos criterios, y la XP por fila se reparte con la revisión, no con la corrección original.
- **Motor es la autoridad del cálculo (decisión 2):**
  - Con `criteria`, Motor recalcula la nota (`Σ score * effective_weight / 100`, una vez a dos decimales, como con `CHALLENGE_CORRECTED`) y los mínimos (falla un criterio aplicable con mínimo y `score < minimum`, la misma regla que `GradingPlanCalculator` en Prácticos).
  - Si su cálculo coincide con el de Prácticos, aplica normalmente.
  - Si no coincide, **aplica igual su propio cálculo** y la revisión queda `APPLIED`, no `CONFLICT`. Además: guarda `source_mismatch = true` y los dos valores en la revisión, deja un log `WARN` con el intento, la revisión y las diferencias, y suma la métrica `grade.rectification.source_mismatch`. Así el alumno y el docente ven el resultado correcto sin depender de soporte, y el equipo se entera para corregir la diferencia.
  - Al estar Motor en lo cierto, el historial de Prácticos (`GET .../grade-adjustments`) puede mostrar otra nota para esa revisión. El front muestra siempre la nota de Motor.
- **Mínimos siempre de Motor:** con criterios, Motor calcula los mínimos a partir de las filas aunque Prácticos no mande `required_minimums_met`. Ese dato del origen solo sirve para detectar `source_mismatch`. Un `required_minimums_met` sin `criteria` se ignora con un `WARN`.
- **Revisión global después de una por criterio:** una revisión sin `criteria` hereda los mínimos y el reparto de XP de la última revisión aplicada que los tenía (o los originales, si no hubo ninguna). Así, si el docente ya hizo cumplir un mínimo y después ajusta la nota global, el alumno no vuelve a quedar desaprobado por el mínimo original.
- **Dispensa:** `minimums_waived` sigue funcionando igual. Si el docente dispensa, gana la dispensa aunque los mínimos no se cumplan. Es por revisión: no se hereda.
- **`AttemptOutcomeCalculator`:** pasarle el cumplimiento de mínimos de la revisión. Las monedas no cambian de regla (`AttemptRewardRules.coins`).
- **Cadena de revisiones:** `applyChain`, `SUPERSEDED`, revisiones `PENDING` fuera de orden y `baselineAfter` tienen que llevar también los criterios y los mínimos de la revisión base.
- **Calificación manual:** la regla de `manual-grade` (con origen `PRACTICAL` y `gradingMode != AUTOMATIC` es conflicto) no cambia. La rectificación por criterio es para intentos con corrección automática.

### 4. Lo que ve el front

- **`AttemptRectificationSummaryResponse`:** sumar `criteria`, los criterios de la revisión vigente con la forma de `AttemptCriterionResponse`, `status` de la revisión recibida con mayor `source_revision` (`PENDING | APPLIED | CONFLICT`, leído de `attempt_grade_revision.application_status`) y el `required_minimums_met` vigente.
- **`AttemptQueryService` / `AttemptFeedbackQuery`:** armar ese campo desde `attempt_grade_revision_criterion` y armar el `experience_breakdown` con los `shares` de la revisión. Que no mezclen la nota de una revisión con las filas de otra.
- **`LocalizedDeterministicCriteria`:** que también se aplique a los criterios de la revisión.

### 5. Accounting

Sin cambios. `AttemptResultPropagationRecorder` ya manda `CHALLENGE_RESULT_RECTIFIED` con `status`, `score`, `target_coins` y `target_experience`.

### 6. Tests

- **Lectura del evento:** viejo sin criterios (igual que hoy), con criterios y con forma inválida (conflicto).
- **Autoridad del cálculo:** nota o mínimos de Prácticos distintos de los de Motor → se aplica el cálculo de Motor, `APPLIED`, `source_mismatch = true`, log y métrica.
- **Origen:** criterios en un evento de Teóricos → se ignoran y el comportamiento es el de hoy.
- **Idempotencia:** el mismo `audit_id` con el mismo contenido y con otro.
- **Mínimos:** un criterio que pasa a cumplir y cambia el veredicto, y la dispensa más criterios.
- **XP:** se reparte con los criterios de la revisión.
- **Orden y persistencia:** revisiones fuera de orden y reinicio del servicio, que no pierde los criterios.
- **Vista:** el original y el vigente se muestran separados.

### 7. Docs

`docs/reference/grade-rectification.md`, `docs/plans/result-rectification.md`, el contrato del evento y el swagger.

## Accounting (tpi-accounting): nivel chico

Sin cambios de código:

- `ChallengeResultRectifier.coinsDelta`: con el mismo veredicto no hay movimiento. Es correcto, porque las monedas no dependen de la nota.
- Si el veredicto cambia, ajusta a `target_coins` y aplica `LifeShieldAdjuster`.
- Los reintentos y las revisiones viejas ya se manejan con `sameRevision`, `StaleRevisionException` y `RevisionConflictException`.

Hay que hacer:

- Confirmar que la versión desplegada coincide con `develop` (`docs/contracts/accounting-service.asyncapi.yaml`).
- Probar con el broker real los dos casos que traen las rectificaciones por criterio: 85 → 70 (sigue aprobado: no se mueven monedas) y 85 → 50 (pasa a desaprobado: descuenta monedas y ajusta vidas). El contrato marca esas respuestas como verificadas solo en el handler.

## Front (2026-PIV-TPI-FE): nivel medio

- **`code-review.service.ts` / `code-review.models.ts`:**
  - Sumar `criteria` (o `dimensions`) con el **logro** de cada fila, y `expected_revision`, al cuerpo del ajuste de nota. La revisión sale de `rectification.result_revision` (o `result_revision`) que la página ya lee de Motor, igual que hace hoy `attempt-settlement.service.ts` en Teóricos.
  - Un `409` de revisión desactualizada muestra "Alguien rectificó este intento mientras lo editabas" y recarga la revisión.
  - Mapear los códigos de error nuevos a textos en `i18n` (es, en, pt).
- **`ResultBreakdownComponent`:**
  - Convertir la vista previa (`teacherPreview`, `editing`, `previewNumbers`) en la edición real.
  - El docente edita el logro o el aporte de uno o varios criterios (el `computed` mantiene los dos sincronizados, y al back viaja el logro), escribe el motivo y confirma con `GenericConfirmModal`.
  - **Mínimos:** cada fila con mínimo muestra "Mínimo: N" mientras se edita (el modelo ya trae `minimum`). Si un criterio queda por debajo, la fila avisa "Queda por debajo del mínimo: el intento va a quedar desaprobado". Al confirmar, si algún criterio queda por debajo, el `GenericConfirmModal` va en modo `destructive`: "Esta rectificación desaprueba el intento. ¿Confirmás?", con el foco en cancelar. No se bloquea, porque bajar un criterio por debajo del mínimo puede ser justo la corrección que el docente quiere hacer.
  - El puntaje que muestra la vista previa sirve de estimación. La XP estimada de hoy (escalar la XP original) se quita o se marca como aproximada: la real la calcula Motor.
- **`practical-review-page`:**
  - Después de confirmar, leer `rectification.status`:
    - `PENDING`: "Rectificación en proceso", y volver a leer cada pocos segundos hasta que cambie.
    - `APPLIED`: refrescar la nota, la XP y las monedas con lo que devuelve Motor.
    - `CONFLICT`: `GenericCallout tone="danger"` con "No se pudo aplicar la rectificación; la nota sigue siendo la anterior". Solo pasa con un payload inválido, que es un bug y no un error del docente.
- **`attempt-feedback.models.ts` / `.rules.ts`:**
  - Leer `rectification.criteria` y, si viene, usarlo para la tabla.
  - Para el aviso de mínimos, usar `rectification.required_minimums_met` cuando no es `null`, en lugar de `result.required_minimums_met`.
  - Mostrar "original → rectificado" por criterio y mantener el aviso de "Ajuste de nota" que ya existe.
- **Feature flag:** la edición solo se muestra si Prácticos tiene la capacidad prendida, ya sea con un campo en la vista del ajuste o con un error de capacidad no disponible.
- **Tests:** specs del servicio (cuerpo y errores), de `result-breakdown` (validación de rangos y confirmación) y de la página (estado pendiente y refresco).

## Alcance ampliado: intentos corregidos por dimensiones

Además de los criterios de una rúbrica (de IA o un plan de corrección), el docente también puede rectificar intentos corregidos por **dimensiones** del motor de corrección: Correctitud, Complejidad, Estilo, Rendimiento y, si la rúbrica lo tiene, el bloque de criterios propios (`CUSTOM_CRITERIA`). Es el caso de las rúbricas preset, como `introductory`.

### Cómo se calcula hoy (Prácticos, `QualityAggregator`)

- Los pesos de la rúbrica se renormalizan sobre las dimensiones que aplican al lenguaje de la entrega. Una dimensión `NOT_APPLICABLE` pesa 0.
- La contribución de cada dimensión es `sub_score * peso_efectivo / 100`. La nota es la suma, redondeada una vez a dos decimales (`HALF_UP`). Las contribuciones que se muestran se reparten por resto mayor, así que suman exactamente la nota.
- **Tope de Correctitud:** si Correctitud queda por debajo de `correctness_threshold` de la rúbrica (50 en los presets), las demás dimensiones aportan 0. No desaprueba el intento, pero recorta la nota.
- No hay mínimos que desaprueben, como en los planes: `required_minimums_met` no aplica.

Motor no guarda las dimensiones. Las lee de la corrección de Prácticos cuando arma la revisión (`AttemptFeedbackQuery.withDimensionBreakdown`) y con sus contribuciones reparte la XP (`ExperienceBreakdown.DimensionShare`).

### Prácticos

- **Pedido:** `grade-adjustments` acepta `dimensions` (lista de `dimension` y `score`), además de `criteria`, con las mismas reglas: es excluyente con `quality`, pide `expected_revision` y `reason`, y es un cambio parcial (lo que no viene conserva su valor). No se aceptan `criteria` y `dimensions` en la misma revisión.
- **Validación:** la dimensión existe en la corrección del intento, aplica y tiene peso efectivo mayor a 0. El `score` va de 0 a 100, con dos decimales como máximo. Error nuevo: `GRADE_ADJUSTMENT_DIMENSION_NOT_EDITABLE`.
- **Cálculo:** se reutiliza `QualityAggregator.aggregate` con los `sub_score` editados y el perfil congelado del intento, sin escribir otra cuenta. Así se respetan la renormalización, el tope de Correctitud, el redondeo y el reparto por resto mayor, igual que en la corrección automática.
- **Persistencia:** la tabla `attempt_grade_adjustment_criteria` suma la columna `kind` (`CRITERION | DIMENSION`), o se crea una tabla hermana. Guarda la foto completa de las dimensiones de la revisión, con `sub_score`, peso efectivo, contribución y si quedó recortada por el tope.
- **Evento:** las dimensiones viajan en el mismo `criteria` de `CHALLENGE_GRADE_RECTIFIED`, con `criterion_id` = nombre de la dimensión y un campo `kind: "DIMENSION"`, más `capped: true` en las que el tope dejó en 0. `required_minimums_met` va vacío.
- **Tests:** el tope de Correctitud en los dos sentidos (bajar por debajo del umbral recorta el resto; subir por encima lo devuelve), una dimensión que no aplica, el reparto por resto mayor y que la nota coincida con la de una corrección automática con los mismos `sub_score`.

### Motor

- **Lectura del evento:** acepta entradas con `kind: "DIMENSION"` y las guarda en `attempt_grade_revision_criterion` con el mismo `kind`.
- **Verificación (decisión 2):** Motor no recalcula el tope de Correctitud. Verifica que la suma de las contribuciones sea la nota. Si no coincide, aplica la suma, marca `source_mismatch` y suma la métrica.
- **Revisión:** si la revisión vigente trae dimensiones, `withDimensionBreakdown` usa esas contribuciones en lugar de las de la corrección de Prácticos, para la tabla y para repartir la XP. `rectification.criteria` las expone con `kind`.
- **Tests:** un intento por dimensiones rectificado, con XP repartida según la revisión, y uno sin rectificar, que sigue igual que hoy.

### Front

- **Editor:** se habilita también para filas de tipo dimensión (hoy lo limita `breakdown().kind === 'criteria'`). No se pueden editar las que no aplican ni las de peso 0.
- **Tope de Correctitud en la vista previa:**
  - Al editar Correctitud, la marca de la barra es el umbral (ya llega como `minimum` de esa fila), con el texto "Por debajo, las demás dimensiones no suman" en lugar de "el intento quedaría desaprobado".
  - Si queda por debajo, la vista del alumno muestra las demás filas en 0, como hace hoy la tabla (`cappedByCorrectness`).
  - Si se edita otra dimensión mientras Correctitud está por debajo del umbral, la fila avisa que no va a sumar hasta que Correctitud llegue al umbral.
- **Envío:** `dimensions` en lugar de `criteria`, con el mismo `expected_revision`.

### Accounting

Sin cambios. Las monedas siguen siendo fijas por aprobar, igual que con los criterios.

Las tres definiciones de este alcance están en "Decisiones tomadas" (5, 6 y 7).

## Orden de despliegue

1. **Acordar** la forma final de los campos nuevos con los equipos (las decisiones de abajo ya están tomadas).
2. **Motor:** lectura, persistencia y cálculo, con tests de eventos viejos. Mergear y desplegar.
3. **Prácticos:** endpoint, tabla y evento, con el flag **prendido**. La PR se abre como **draft** y se pasa a lista para revisión recién cuando la PR de Motor está mergeada y desplegada. Mientras tanto se puede revisar y ajustar, pero no se mergea.
4. **Accounting:** verificar con el broker real (sin código).
5. **Front:** la edición real. Se puede mergear antes que Prácticos, porque la edición solo aparece cuando Prácticos expone la capacidad.
6. **Prueba de punta a punta** en un entorno de prueba con los casos de abajo, y después a producción. Si algo falla en producción, se apaga el flag de Prácticos con un cambio de configuración, sin tocar código.

## Casos de prueba de punta a punta

- Un criterio editado que **no cambia** el veredicto: cambian la nota y la XP, no cambian las monedas.
- Un criterio editado que **pasa a desaprobado**: Accounting descuenta monedas y ajusta vidas según el escudo.
- Un criterio editado que **pasa a aprobado**: Accounting acredita monedas.
- Un criterio que **pasa a cumplir su mínimo** y cambia el veredicto.
- Dispensa de mínimos junto con edición de criterios.
- Varios criterios editados en una misma revisión, y dos revisiones seguidas.
- Dos docentes al mismo tiempo: el segundo recibe un error de revisión desactualizada.
- Reintento del evento (mismo `audit_id`) y evento con otro contenido (conflicto).
- Cálculo de Prácticos distinto del de Motor: se aplica el de Motor, aparece la métrica y el front muestra la nota de Motor.
- Un criterio bajado por debajo del mínimo: el front pide confirmación destructiva y el intento queda desaprobado.
- Motor caído durante la publicación: queda pendiente y se aplica al volver.
- Intento viejo sin criterios congelados: el endpoint lo rechaza con un error claro.
- Rectificación global (sin criterios) después de una por criterio, y al revés.
- Intento corregido por dimensiones: bajar Correctitud por debajo del umbral deja las demás dimensiones en 0, y subirla las devuelve.
- Intento corregido por dimensiones: la nota rectificada coincide con la de una corrección automática con los mismos logros.

## Decisiones tomadas

### 1. Qué criterios puede rectificar el docente

**Todos los aplicables**, incluidos los determinísticos (tests). Solo quedan afuera los de peso 0 y los que no aplican. La fila rectificada indica que el puntaje lo ajustó el docente, para que el alumno entienda por qué no coincide con el resultado de los tests. La recalculación masiva (`GradingRecalculation`) sigue siendo la herramienta para un test mal escrito que afecta a todos los intentos.

### 2. Quién decide la nota y los mínimos de una revisión

**Prácticos calcula y Motor manda.**

- **Al guardar** (sincrónico): Prácticos valida todo y calcula la nota y los mínimos. Si hay un error del docente, responde el error al front y no guarda nada.
- **Al aplicar** (asincrónico): Motor recalcula con los criterios del evento. Si coincide, aplica. Si no coincide, aplica su propio cálculo, deja la revisión `APPLIED` con `source_mismatch = true`, registra un log `WARN` y suma la métrica `grade.rectification.source_mismatch`. Nadie depende de soporte para que el alumno vea el resultado correcto, y el equipo se entera por la métrica para corregir la diferencia.
- **`CONFLICT`** queda solo para lo que ya existía (revisión fuera de orden, calificación manual) y para un payload con forma inválida.
- **Front:** antes de confirmar, avisa si un criterio queda por debajo de su mínimo y pide confirmación destructiva con `GenericConfirmModal`. No lo bloquea.
- La dispensa de mínimos (`minimums_waived`) sigue ganando como hoy.

### 3. Cómo se evita que dos docentes se pisen

**`expected_revision` en el cuerpo**, obligatorio cuando viene `criteria`. Prácticos lo pasa a `adjustIfCurrent`, que ya existe; si la revisión vigente es otra, responde `409` con `GRADE_ADJUSTMENT_STALE_REVISION` y la revisión vigente en `params`. El front toma la revisión de lo que ya lee de Motor. El ajuste global sin `criteria` sigue igual, sin revisión obligatoria.

### 4. Teóricos

**Fuera de este plan.** Motor procesa `criteria` solo cuando el origen es Prácticos, y los nombres del payload son neutros para que Teóricos lo pueda adoptar después. Su plan está aparte, en `criterion-rectification-theoretical-plan.md`, para que lo implementen si quieren.

### 5. Tope de Correctitud en las notas rectificadas

**Se aplica igual que en la corrección automática.** Si el logro de Correctitud queda por debajo de `correctness_threshold` (comparación estricta: en el umbral exacto no corta), las demás dimensiones aportan 0. Si el docente la sube al umbral o más, vuelven a sumar. No desaprueba por sí solo: desaprueba solo si la nota queda bajo la de aprobación. Ejemplo con Correctitud 80 %, Estilo 20 % y umbral 50: Correctitud 60 y Estilo 100 dan 68; Correctitud 49 y Estilo 100 dan 39,2, porque Estilo queda en 0. La parte del front se termina de definir más adelante.

### 6. Qué viaja al back: el logro

**El pedido recibe el logro (`score`, de 0 a 100) de cada criterio o dimensión, y Prácticos calcula el aporte.** En la pantalla, el docente edita el logro o el aporte, y el `computed` mantiene los dos sincronizados. Al back viaja siempre el logro, porque en una dimensión el aporte puede ser 0 por el tope con cualquier logro, y entonces no alcanza para saber qué logro quiso poner el docente.

### 7. Bloque de criterios propios (`CUSTOM_CRITERIA`)

**Se edita como una sola dimensión** en esta versión. Editar cada criterio de adentro implica recalcular el `sub_score` del bloque a partir de ellos, y queda para más adelante.
