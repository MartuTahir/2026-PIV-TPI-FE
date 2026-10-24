# Plan: key personal del profesor en más funciones de IA

Creado el 2026-10-24. Backend: `tpi-llm` (rama base `develop`, commit `0080ec457`). Front: este repo.
Versión compartible del mismo plan: <https://claude.ai/artifact/2CMG4gBdqCW5XbydNgVUR6>.

Hoy la key personal de un profesor solo sirve para el **Tutor** (por curso) y el **Generador de teóricos** (por profesor). Este plan la extiende a más funciones, sin tocar la calibración de modelos.

## Cómo marcar las tareas (para el agente que las trabaje)

- Cada tarea tiene **una sola casilla** `- [ ]`. Cuando la tarea esté **terminada y sus tests pasen**, tildala con una X: cambiá `- [ ]` por `- [x]`.
- En la línea `Hecho:` de esa tarea escribí fecha, quién (persona o agente), rama o PR y una nota corta.
- Si una tarea queda bloqueada, dejá la casilla vacía y escribí el motivo en `Bloqueo:`.
- Los bullets de "Criterios" son lo que hay que cumplir; no llevan casilla.
- No borres tareas ni cambies sus IDs. Si falta una tarea, agregala al final de su fase con un ID nuevo (`B18`, `F8`, ...).
- Cada vez que tildes una tarea, sumá una línea al "Registro de avance" del final.

## Alcance

- **Entra:** clasificador del tutor, @agente (con su propio uso de key personal, aparte del tutor), generador de prácticos, corrector de prácticos, corrector de abiertas y evaluadores (tutor y abiertas) solo con el mismo modelo que ya calibró la administración.
- **Queda fuera:** chat del material y RAG, embeddings, moderación social, asistente del evaluador (borrador de prompt y casos de referencia) y la calibración de modelos nuevos de key personal.
- **Entrega:** una sola PR de backend, hecha por el equipo de backend. El front sigue después.

## Decisiones tomadas

| Tema              | Decisión                                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Cardinalidad      | Una key por función y por curso; la última activación reemplaza a la anterior                                                          |
| Quién activa      | Cualquier profesor del curso                                                                                                           |
| Si la key falla   | Cae a la plataforma; en evaluadores, al mismo modelo con la credencial de la plataforma (D1)                                           |
| Modelos elegibles | Solo los recomendados para la función; donde no hay recomendado, cualquier modelo de chat (S2). Evaluadores: solo el mismo modelo (D2) |
| Calibración       | Fuera del plan: no se calibran modelos nuevos de key personal                                                                          |
| Tope por alumno   | El mismo del tutor, en lo que ven los alumnos; no aplica al generador de prácticos (S5)                                                |
| Consumo           | Lo ve solo el propio profesor                                                                                                          |
| Corte automático  | 3 fallas seguidas → 10 min, duplicando hasta 60; saldo agotado se reabre al rotar la key o con "Probar" (D5)                           |
| Aviso             | Solo el estado en el drawer de la card (S4)                                                                                            |
| Interruptores     | Ninguno (S3): apagar una función exige un despliegue o un revert                                                                       |

## Decisiones y supuestos resueltos

Todas están cerradas. Se listan para que el agente sepa por qué las tareas son como son.

- **D1. Fallback del evaluador.** El backend lo prohíbe a propósito (`EVALUATOR_FALLBACK_FORBIDDEN`). Resolución: si la key del profesor falla en un evaluador, cae al **mismo modelo con la credencial de la plataforma**, como excepción acotada documentada en el ADR (B12).
- **D2. Evaluadores con el mismo modelo calibrado.** Los evaluadores usan la key del profesor solo con el mismo modelo que ya calibró la administración (el evaluador activo del curso). La calibración no se toca. "Mismo modelo" = igualdad de `providerKey`, host de destino, `modelId` y `modelVersion` (B13).
- **D3. Dominio del generador de prácticos.** `AUTHORING` es el generador de prácticos. Las tareas con dominio `GENERATOR` de `AuthoringJobRunner` (`PromptDraftTask`, `GoldenSetProposalTask`) son el asistente del evaluador y no consultan la key personal.
- **D4. `PERSONALIZED_CHALLENGE`.** Ningún código de producción lo asigna. No entra al plan.
- **D5. Corte automático.** 3 fallas seguidas → 10 minutos de suspensión, duplicando hasta 60; se reinicia con un éxito; N y minutos configurables.
- **D6. Asistente del evaluador.** Sigue con la key de la plataforma; no entra a este plan.
- **S1 (reemplazada por D7).** Antes: el @agente usaba la key del tutor. Ya no: el @agente tiene su propio uso `agent`. El chat del material (respuesta del chat con RAG), la indexación y los embeddings siguen con la plataforma.
- **S2.** Solo modelos recomendados para esa función; donde el backend no recomienda ninguno (generador de prácticos, corrector de prácticos, corrector de abiertas), cualquier modelo de chat. **Cambia lo que hoy puede elegir un profesor** en Tutor y Generador de teóricos (hoy cualquiera; pasaría a solo `openai/gpt-oss-120b`) y en el clasificador (solo `openai/gpt-oss-20b`).
- **S3.** Sin interruptores. Riesgo aceptado: apagar una función exige un despliegue o un revert.
- **S4.** El aviso al suspender es solo el estado en el drawer.
- **S5.** El tope por alumno no aplica al generador de prácticos.
- **D7. @agente como función propia (PR #308), confirmada el 2026-10-24.** La PR [2026-P4-BE/tpi-llm#308](https://github.com/2026-P4-BE/tpi-llm/pull/308) crea `ModelFunction.AGENT` (hereda `TUTOR` si no tiene fila propia). Decisión: la key personal del @agente es un uso propio `agent` (dominio `AGENT`, función `AGENT`, una activación por curso), independiente de la del tutor. El enrutamiento va por el dominio de la llamada, así que funciona aunque el agente herede la configuración del tutor y la llamada salga con función `TUTOR`; no se modifica `AgentModelResolution` ni `AgentMentionService`. Un profesor con key solo en el tutor no la ve en el agente: este sale con la plataforma. La rama de trabajo parte de la PR #308 (ver B18).
- **A1. Migración autorizada (2026-10-24).** La persona autorizó una migración Flyway para B1 (el `CHECK` de `llm.personal_key_course_activation.function` en V175 solo admite `generator` y `tutor`). La PR #308 ya usa `V184`: la nuestra era **`V185`** (quedó **`V186`** al integrar la #308; la del corte temporal de B9 es **`V187`**) (o el siguiente número libre al integrar). Debe: ampliar ese `CHECK` con `moderator`, `authoring`, `practical_grader`, `open_answer_grader`, `agent` y `evaluator` (este último para la Fase 2, para no migrar dos veces) y crear un índice único parcial por curso para cada uso `sharedByCourse`, como el de V175 para `tutor`. B9 y B10 pueden necesitar otra migración: **hay que volver a pedir permiso** antes de escribirla.

## Lo que dice el código de `tpi-llm`

Sale de leer `develop` (`0080ec457`, 2026-10-24), sin correr nada. El equipo de backend puede corregirlo.

| Pregunta                                    | Respuesta                                                                                                                                                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dominio del clasificador del tutor          | Hereda `TUTOR`: corre dentro de `AiCallScope.with(TUTOR, ...)` y no fija atribución propia                                                                                                                              |
| Dominio del evaluador                       | `EVALUATOR` en `AttemptEvaluationService`; la calibración corre bajo `PLATFORM`                                                                                                                                         |
| Dónde decide el modelo el evaluador         | En tres lugares: `ModelInvocationService.invoke` / `invokeEvaluator`, `GatewayOpenAnswerJudge` y `GatewayPracticalGraderModel`                                                                                          |
| Qué cuenta como "mismo proveedor"           | Un deployment tiene `provider`, `modelId` y `modelVersion`; la credencial tiene `providerKey` y el destino. El protocolo solo no alcanza (Groq y OpenRouter comparten `openai-compatible`)                              |
| `chat_verified_at`                          | Solo lo exige activar un candidato de evaluador; al corregir no se mira (`resolveEnabledDeployment`)                                                                                                                    |
| Hash del perfil                             | Al corregir un intento se validan las dimensiones de la rúbrica; el `expectedProfileHash` es de calibración y shadow y no sale de la credencial                                                                         |
| Costo con key personal                      | Ya resuelto en general: toda llamada con credencial con dueño pasa por `PersonalKeyCall`, corre sin costo para la plataforma y `GatewayBudget` la salta; no descuenta del presupuesto del curso ni del saldo del alumno |
| Circuit breaker                             | La clave incluye el `credentialId`: cada key tiene su propio breaker. Falta un test para keys personales                                                                                                                |
| Si el evaluador falla hoy                   | `AttemptEvaluationService` lo convierte en una corrección diferida (`Deferral`)                                                                                                                                         |
| `PromptDraftTask` y `GoldenSetProposalTask` | No consultan la key personal: usan `GatewayEvaluatorAuthoringModel` con la configuración de la plataforma                                                                                                               |

## Entorno de trabajo del backend (anotado el 2026-10-24)

- **Repo y rama:** `/Users/nina/Desktop/todoTpi/tpi-llm`. Worktree `/Users/nina/Desktop/todoTpi/tpi-llm-personal-key-mas-funciones`, rama `feature/personal-key-mas-funciones`. Parte de la cabeza de la PR #308 (`1b85d388c`, traída con `git fetch origin pull/308/head`), no de `develop` (`fd0b8a518`). La rama `feature/ampliar-ai-gateway` no figura en `origin`.
- **La #308 sigue viva:** al leerla tenía otra cabeza; hoy son 5 commits, el último cierra huecos de la revisión. Si Lara la actualiza, rebasar. Mientras no se integre, un PR nuestro llevaría sus commits: avisar al equipo antes de publicarlo.
- **Reglas de `AGENTS.md` de tpi-llm que aplican:** sin migraciones, cambios de contrato OpenAPI ni dependencias nuevas sin permiso de la persona (la migración de B1 está autorizada en A1; B9 y B10 piden permiso aparte); sin push, sin `Co-Authored-By`; no tocar reglas de Checkstyle, PMD ni el umbral de cobertura del 90 %; commits en Conventional Commits.
- **Cómo compilar y testear:** no hay JDK en el Mac. Se usa Docker con `eclipse-temurin:21-jdk` y `~/.m2` (memoria `tpi-llm-verify-docker`). Un test puntual: `./mvnw -B -o -q -pl app -am test -Dtest=<Clase> -Dsurefire.failIfNoSpecifiedTests=false` dentro del contenedor; el `verify` completo y el gate de `AGENTS.md` (§6.D) se corren al final, no en cada tarea. Hay que abrir Docker Desktop antes.
- **Revisión de la #308 (para pasarle a Lara):** issue sin vincular, checklist sin tildar y bloque de comandos de testing mal armado.

## Fase 1: backend sin evaluadores (`tpi-llm`)

### B1. Mapeo por (dominio, función)

- [x] **B1.** `PersonalKeyUse.of(domain)` es 1 a 1 entre dominio y uso; el clasificador comparte el dominio `TUTOR` con el tutor, así que la clave debe ser (dominio, función).
  - Criterios: agregar usos para clasificador (`MODERATOR`), generador de prácticos (`AUTHORING`), corrector de prácticos (`PRACTICAL_GRADER`) y corrector de abiertas (`OPEN_ANSWER_GRADER`), cada uno con nombre en la ruta, `ModelFunction`, `AiCallDomain` y cardinalidad por curso (`sharedByCourse`).
  - Archivos: `domain/ai/PersonalKeyUse.java`, `domain/ai/AiCallDomain.java`.
  - Ajuste (verificado en `develop` `fd0b8a518`): `PersonalKeyUse.of` pasa a recibir (dominio, función) y se actualizan sus llamadores. Incluye la migración `V185` de A1 (hoy el `CHECK` de V175 solo admite `generator` y `tutor`) y su test de upgrade.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Usos MODERATOR, AUTHORING, PRACTICAL_GRADER, OPEN_ANSWER_GRADER y AGENT; of(dominio, función); V185 con test de esquema y de upgrade (IT pendiente del gate).
  - Bloqueo:

### B1b. Solo modelos recomendados (S2)

- [x] **B1b.** Validar el modelo elegido al activar la key.
  - Criterios: validar contra `RecommendedModels.functionsFor`; donde no hay recomendado, aceptar cualquier modelo de chat; avisar el cambio de comportamiento en Tutor, Generador de teóricos y clasificador.
  - Archivos: `domain/ai/RecommendedModels.java`, `PersonalKeyActivationService`.
  - Depende de: B1.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. RecommendedModels.admits/recommendedFor; se valida al activar y se rechaza con LLM_DEPLOYMENT_KIND_MISMATCH (sin código nuevo); Candidate suma modelId.
  - Bloqueo:

### B2. Generalizar las activaciones

- [x] **B2.** Reemplazar los ternarios generador/tutor por una búsqueda por uso.
  - Criterios: `PersonalKeyActivationService.activate` y `deactivate`; `PersonalKeyActivationPort` y `PersonalKeyActivationRepository` (hoy con `generator()` y `tutor()` fijos); `PersonalKeyOverrideCleanup`; revisar que `PersonalKeyUse.parse` no falle con filas viejas y nuevas.
  - Depende de: B1.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. PersonalKeyActivationPort.find(curso, uso, docente) reemplaza generator()/tutor(); service, repositorio y cleanup generalizados; la vista lista todos los usos.
  - Bloqueo:

### B3. Enrutamiento y control del Gateway

- [x] **B3.** Un resolvedor por uso y un `admits()` general.
  - Criterios: reescribir `PersonalKeyRouting` (hoy un valor nuevo cae en la rama del tutor); ajustar `GatewayTargetRevision` (`PersonalKeyNotAllowedException`); B3b: test de que una key personal rota no abre el breaker de la plataforma (la clave del breaker ya incluye el `credentialId`).
  - Depende de: B1, B2.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. PersonalKeyRouting.resolve(uso, atribución) + admits(atribución, función, key, dueño); GatewayTargetRevision pasa la función. B3b: PersonalKeyBreakerIsolationTest (todas las funciones, incluye AGENT y PRACTICAL_GRADER).
  - Bloqueo:

### B4. Clasificador del tutor

- [x] **B4.** Intento con la key antes de la cadena del sistema; si falla, sigue la cadena (como `PersonalTutorAttempt`).
  - Archivos: `TutorIntentClassifier`, `TutorEconomicGate`.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. PersonalKeyAttempt (intento con la key personal y fallback al sistema) en ModelInvocationService para MODERATOR; TutorEconomicGate no cotiza etapas con key personal; tests ModelInvocationPersonalClassifierTest y TutorEconomicGateTest.
  - Bloqueo:

### B5. Generador de prácticos

- [x] **B5.** Intento con la key y fallback a la plataforma.
  - Archivos: `AuthoringChangeSetProducer` (línea ~135).
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. AUTHORING entra al intento con key personal de ModelInvocationService (AuthoringChangeSetProducer no cambia, usa models.invoke); fallback al modelo del sistema. Test en ModelInvocationPersonalFunctionTest.
  - Bloqueo:

### B6. Corrector de prácticos

- [x] **B6.** Intento con la key y fallback a la plataforma.
  - Archivos: `GatewayPracticalGraderModel` (resolución del modelo, línea ~198).
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. GatewayPracticalGraderModel intenta la key personal (costo 0, reserva liberada) y cae al modelo del curso; PersonalKeyAttempt pasa a ser genérico (Call<T>). Tests en GatewayPracticalGraderModelTest.
  - Bloqueo:

### B7. Corrector de abiertas

- [x] **B7.** Intento con la key y fallback a la plataforma.
  - Archivos: `GatewayOpenAnswerJudge` (línea ~198; hoy usa `OPEN_ANSWER_GRADER` y, si no hay, `EVALUATOR`), `AiCorrectionRefiner`.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. GatewayOpenAnswerJudge intenta la key personal (setter @Autowired opcional) y cae al modelo OPEN_ANSWER_GRADER/EVALUATOR del sistema; AiCorrectionRefiner no cambia. Tests en GatewayOpenAnswerJudgeTest.
  - Bloqueo:

### B8. Tope por alumno

- [x] **B8.** Generalizar `capReached` y `personalTutorSpend` a lo que ven los alumnos.
  - Criterios: no aplica al generador de prácticos (S5).
  - Archivos: `PersonalKeyRouting`, repositorio de activaciones.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. PersonalKeyUse.visibleToStudents(); resolve() aplica el tope salvo AUTHORING/GENERATOR; personalTutorSpend pasa a personalKeySpend y suma tutor/agent/practical_grader/open_answer_grader con credencial USER. Los correctores no traen alumno, así que no tienen tope. La consulta SQL se prueba en el IT del gate.
  - Bloqueo:

### B9. Suspensión y reapertura

- [x] **B9.** Reutilizar `CredentialEconomicAvailability` y sumar la suspensión temporal.
  - Criterios: prender y probar la suspensión económica para keys personales (flag `llm.gateway.economy.credential-availability-enabled`, hoy apagado; suspende al agotarse la cuota y no se reabre sola); nuevo estado `SUSPENDED` con motivo y fecha en `GET .../personal-keys`; un "Probar" **del profesor** que reabra su key (hoy `administrativeProbe` es solo del admin); suspensión temporal para otras fallas con N y minutos configurables (D5).
  - Depende de: B2.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. V186 autorizada por la persona ('confirmo'): reason REPEATED_FAILURES + suspended_until/consecutive_failures/backoff_minutes en credential_economic_availability. Las keys personales se cuidan sin el flag global (el flag sigue apagado para las de plataforma); N/10/60 configurables (llm.gateway.personal-keys.*); PersonalKeyRouting no prueba keys suspendidas; GET suma status SUSPENDED + suspended_reason/at/until; nuevo POST /courses/{id}/personal-keys/{function}/probe (Probar del docente, reabre y reinicia la cuenta). Tests: unitarios + PersonalKeySuspensionIT; IT ajustados a S2 (activación por SQL en PersonalKeyIT).
  - Bloqueo:

### B10. Consumo propio del profesor

- [x] **B10.** Registrar el gasto por key personal y exponerlo en un `GET` del propio profesor.
  - Archivos: `AiConsumptionRepository` y endpoint nuevo.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. El gasto por key ya queda en ai_call_log (credential_id, cost_usd) y alimenta spentInPeriod: sin migración. Nuevo GET /me/ai-consumption/credentials (MyKeysConsumptionController) con AiCredentialFundsService.ownerCredentialsInPeriod, solo las keys del propio docente. Falta documentarlo en el OpenAPI (B12) y cubrir el endpoint en el IT del gate.
  - Bloqueo:

### B11. Validación en el controlador

- [x] **B11.** Validar el uso nuevo en `PersonalKeyController.use()` con errores claros. Sin feature flags (S3).
  - Depende de: B1.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. use() deriva los valores permitidos de PersonalKeyUse (422 con allowed); requireCanChange ya cubría los usos por curso. Sin feature flags (S3). Test PersonalKeyControllerTest.
  - Bloqueo:

### B12. Contrato, ADR y tests

- [x] **B12.** Cerrar el contrato y la documentación.
  - Criterios: OpenAPI con los usos nuevos y `SUSPENDED`; ADR de la ampliación (incluye la excepción de D1); tests de enrutamiento y `admits()` por uso, fallback por función, tope, suspensión y reapertura, aislamiento del breaker.
  - Depende de: B1 a B11, B16, B17.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. OpenAPI 4.23.0 (usos nuevos incl. evaluator, SUSPENDED + suspended_*, POST .../probe, GET /me/ai-consumption/credentials, 422 con params.recommended) y ADR-029 con la excepción D1. Tests de enrutamiento/admits por uso, fallback, tope, suspensión/reapertura y breaker ya cubiertos en B3-B10/B16/B17; contract tests en verde. El valor evaluator del contrato lo implementan B13 a B15.
  - Bloqueo:

### B16. Blindaje de la calibración

- [x] **B16.** La calibración no se modifica, pero `CalibratedEvaluatorPromotion.promote` puede reasignar el evaluador de toda la plataforma y el evaluador no tiene respaldo; nada de las keys personales debe alcanzarla.
  - Criterios: test de que un deployment de key personal no puede ser candidato de calibración ni llegar a `replaceSingle(EVALUATOR, ...)`; rechazo en `promote` y en `markVerifiedByCalibration` si la credencial tiene dueño (`ownerUserId`); test de que `admits()` rechaza `PLATFORM` para keys personales.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Rechazo LLM_DEPLOYMENT_FOREIGN_SCOPE en createCandidate (hueco real: aceptaba credencial de un docente), markVerifiedByCalibration y promote (nuevo CalibrationCredentialPort.isPersonalKey, default false). replaceSingle ya rechazaba; tests nuevos de EVALUATOR y de admits() con PLATFORM. Calibración sin otros cambios.
  - Bloqueo:

### B17. @agente con su propia key (D7)

- [x] **B17.** El @agente corre bajo el dominio `AGENT` y usa el uso propio `agent`, con su activación aparte de la del tutor.
  - Criterios: agregar el uso `agent` (ruta `agent`, dominio `AGENT`, función `AGENT`, `sharedByCourse`) y mapear (`AGENT`, cualquier función) a él en `PersonalKeyUse.of`; usar la key solo en la generación del @agente (la recuperación y los embeddings siguen con la plataforma, porque la key personal solo responde chat); mismo fallback y mismo tope que el tutor; el valor `agent` entra en el `CHECK` de la migración `V185` (A1).
  - Archivos: `AgentMentionService`, `ProtectedMentionExecutor`, `RagQueryService`.
  - Depende de: B1, B3, B18.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Intento con uso AGENT por dominio (función AGENT o TUTOR heredada) antes de la cadena en ModelInvocationService; ProtectedMentionExecutor no cotiza la etapa del tutor cuando hay key del agente; mismo tope que el tutor vía resolve(). AgentMentionService, RagQueryService y AgentModelResolution sin cambios (recuperación y embeddings siguen con la plataforma). Tests en ModelInvocationPersonalTutorTest y ProtectedMentionExecutorTest.
  - Bloqueo:

### B19. La bolsa del curso no frena la key personal

- [x] **B19.** La bolsa de dinero del curso es de las keys de la plataforma; la key personal del docente no la usa.
  - Criterios: con la bolsa agotada, el generador de prácticos y el corrector de abiertas prueban solo la key personal (sin caer al modelo del sistema); sin key personal o si falla, siguen con el error de bolsa agotada. Con bolsa disponible no cambia nada.
  - Archivos: `AuthoringChangeSetProducer`, `AiCorrectionRefiner`, `ModelInvocationService.invokeWithPersonalKeyOnly`, `OpenAnswerJudgePort.evaluateWithPersonalKey`.
  - Depende de: B5, B7.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Agregada a pedido de la persona. Cambié la aserción de tres tests existentes (de `verifyNoInteractions` a "el modelo del sistema nunca se llama") porque ahora puede llamarse la key personal.
  - Bloqueo:

## Fase 2: evaluadores con el mismo modelo (`tpi-llm`)

Hay tres puntos distintos donde se decide el modelo de un evaluador; no hay un lugar único. Ninguna de estas tareas toca la calibración.

### B13. Regla de equivalencia de modelo

- [x] **B13.** Programar "mismo modelo" y rechazar cualquier otro al activar la key.
  - Criterios: igualdad de `providerKey`, host de destino (de `configuration`), `modelId` y `modelVersion` con el evaluador activo del curso; test de que cualquier modelo que no cumpla la regla se rechaza.
  - Archivos: `PersonalKeyRouting` o un servicio nuevo de equivalencia, `PersonalKeyActivationService`.
  - Depende de: B3.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Uso EVALUATOR + EvaluatorModelEquivalence (providerKey, host de baseUrl, modelId, modelVersion) contra el evaluador activo del curso (curso o global). Se valida al activar (422 LLM_DEPLOYMENT_KIND_MISMATCH con el modelo esperado) y se revalida en PersonalKeyRouting en cada llamada. Tests EvaluatorModelEquivalenceTest y de activación/enrutamiento.
  - Bloqueo:

### B14. Evaluador del tutor con la key del profesor

- [x] **B14.** Intento con la key del profesor en la corrección de intentos, con el mismo modelo.
  - Criterios: intento en `ModelInvocationService.invoke` / `invokeEvaluator` usando el mismo modelo con la credencial del profesor (la corrección de intentos entra por `invoke`, `AttemptEvaluationService:447`; shadow y calibración por `invokeEvaluator`); fallback al mismo modelo con la credencial de la plataforma (D1), antes de la corrección diferida; test de que no descuenta del presupuesto del curso ni del saldo del alumno (la exención ya existe en `PersonalKeyCall`).
  - Depende de: B13.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. ModelInvocationService.invoke(EVALUATOR) en dominio EVALUATOR prueba la key personal con las claves de la rúbrica y, ante cualquier falla, cae al mismo modelo con la credencial de la plataforma (D1) antes de la corrección diferida. invokeEvaluator (calibración/shadow, dominio PLATFORM) no la consulta. La exención de presupuesto sigue siendo la de PersonalKeyCall (GatewayPersonalKeyTest). Tests en ModelInvocationPersonalFunctionTest.
  - Bloqueo:

### B15. Evaluador de abiertas con la key del profesor

- [x] **B15.** Intento con la key en `GatewayOpenAnswerJudge` (hoy usa `OPEN_ANSWER_GRADER` y, si no hay, `EVALUATOR`), con la misma regla de equivalencia y el mismo fallback.
  - Depende de: B7, B13, B14.
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. GatewayOpenAnswerJudge: sin modelo propio de corrector (usa el del evaluador) prueba la key del uso evaluator tras la de open_answer_grader; PersonalKeyUse.of(OPEN_ANSWER_GRADER, EVALUATOR) = EVALUATOR; misma equivalencia (PersonalKeyRouting) y mismo fallback. Tests en GatewayOpenAnswerJudgeTest.
  - Bloqueo:

### B18. Coordinar con la PR #308 (AI Gateway: agente, generador por curso, Gemini)

- [x] **B18.** Antes de integrar, revisar el cruce con la PR #308 y resolverlo.
  - Criterios: la rama `feature/personal-key-mas-funciones` parte de la cabeza de la PR #308 (`1b85d388c`, traída por `refs/pull/308/head`, porque la rama `feature/ampliar-ai-gateway` no figura en `origin`); cuando #308 entre a `develop`, rebasar y renumerar `V185` si hace falta; revisar los archivos que ambas tocan (`ModelInvocationService`, que en #308 excluye `AGENT` de `globalFallbacks`; `GatewayBudget`, con tope propio del agente de 2000 llamadas y 5 USD; `ModelFunction.ownBreaker()`, que incluye `AGENT`); en B3b, el test del breaker cubre también `AGENT`; la PR no se publica con commits ajenos sin avisar al equipo.
  - Depende de: nada (se hace en paralelo a B1 y se cierra antes de B17).
  - Hecho: 2026-10-24, agente, rama `feature/personal-key-mas-funciones`. Cabeza de la #308 sin cambios (1b85d388c); la rama parte de ella. Revisados los cruces: ModelInvocationService (globalFallbacks excluye AGENT; el intento personal va antes y no lo toca), GatewayBudget (tope propio del agente; la llamada personal lo salta con PersonalKeyCall) y ownBreaker (cubre AGENT; PersonalKeyBreakerIsolationTest). V185 sigue libre. No se publicó nada: la PR lleva commits de la #308 hasta que se integre.
  - Bloqueo:

## Front (después del backend)

El front ya muestra las cards de modelos del curso en solo lectura, con la key personal dentro del drawer de Tutor y Generador de teóricos. Estas tareas lo extienden.

### F1. Tipos y funciones

- [x] **F1.** Ampliar `PersonalKeyUse` y `FUNCTION_OF_USE` a los usos nuevos.
  - Criterios: agregar `OPEN_ANSWER_GRADER` a `LlmFunction`, `FUNCTIONS` y a i18n (es y en).
  - Archivos: `function-models.models.ts`, `function-models.service.ts`.
  - Depende de: B1.
  - Hecho: 2026-10-24. Se trajo `feature/admin-agent-grader-cards` (suma `AGENT` y `OPEN_ANSWER_GRADER` a `LlmFunction`, `FUNCTIONS` e i18n). `PersonalKeyUse` tiene los 8 usos y `FUNCTION_OF_USE` los mapea; los controles de key siguen solo en Tutor y Generador hasta F2.
  - Bloqueo:

### F2. Slot "Usar mi key" en las cards nuevas

- [ ] **F2.** Habilitar el slot en las cards de las funciones que el backend ya acepta; las demás siguen en solo lectura.
  - Archivos: `course-ai-panel.component.ts`, `course-ai-models.component.ts`.
  - Depende de: F1.
  - Hecho:
  - Bloqueo:

### F2b. Selector solo con modelos recomendados (S2)

- [ ] **F2b.** El selector de cada función ofrece solo los modelos recomendados para ella; si el backend no recomienda ninguno, cualquier modelo de chat; para evaluadores, solo el modelo equivalente (D2).
  - Archivos: `course-ai-panel.component.ts` (`optionsByUse`).
  - Depende de: B1b.
  - Hecho:
  - Bloqueo:

### F3. Estados nuevos en el drawer

- [ ] **F3.** Estado "suspendida" con motivo y fecha, y botón "Probar" del profesor para reabrir una key suspendida (B9).
  - Archivos: `personal-key-use.component`.
  - Depende de: B9.
  - Hecho:
  - Bloqueo:

### F5. Mi consumo con mis keys

- [ ] **F5.** Vista del propio profesor con su gasto por key personal.
  - Depende de: B10.
  - Hecho:
  - Bloqueo:

### F6. Cadena de respaldo en solo lectura

- [ ] **F6.** En el drawer del Tutor, mostrar la cadena que sigue si falla la key (principal y respaldos del curso, ya disponibles en `courseAssignments`).
  - Depende de: nada.
  - Hecho:
  - Bloqueo:

### F7. Tests y textos

- [ ] **F7.** Tests de cada pieza nueva y claves de i18n en es y en, sin dejar claves sin uso.
  - Hecho:
  - Bloqueo:

## Registro de avance

Una línea por cambio.

| Fecha      | Quién  | Qué pasó                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-24 | Agente | B19: la bolsa del curso agotada ya no frena la key personal (solo la personal, sin caer al sistema) en el generador de prácticos y el corrector de abiertas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-10-24 | Agente | Rebase: la #308 (y la #309, #310, #311) entraron a `develop` (`bc17e722a`). La V185 la ocupó `V185__rag_reindex_claims`, así que las migraciones de este plan quedaron como **V186** (usos nuevos, B1) y **V187** (corte temporal, B9). Rama rebasada sin conflictos de fondo (solo el IT de upgrade, el OpenAPI —ahora 4.23.0 sobre 4.22.1— y un cambio compatible en `ProtectedMentionExecutor`). Tests agregados/modificados en verde. Copia previa en `backup/personal-key-pre-rebase`.                                                                                                                                                       |
| 2026-10-24 | Agente | B15: GatewayOpenAnswerJudge: sin modelo propio de corrector (usa el del evaluador) prueba la key del uso evaluator tras la de open_answer_grader; PersonalKeyUse.of(OPEN_ANSWER_GRADER, EVALUATOR) = EVALUATOR; misma equivalencia (PersonalKeyRouting) y mismo fallback. Tests en GatewayOpenAnswerJudgeTest.                                                                                                                                                                                                                                                                                                                                    |
| 2026-10-24 | Agente | B14: ModelInvocationService.invoke(EVALUATOR) en dominio EVALUATOR prueba la key personal con las claves de la rúbrica y, ante cualquier falla, cae al mismo modelo con la credencial de la plataforma (D1) antes de la corrección diferida. invokeEvaluator (calibración/shadow, dominio PLATFORM) no la consulta. La exención de presupuesto sigue siendo la de PersonalKeyCall (GatewayPersonalKeyTest). Tests en ModelInvocationPersonalFunctionTest.                                                                                                                                                                                         |
| 2026-10-24 | Agente | B13: Uso EVALUATOR + EvaluatorModelEquivalence (providerKey, host de baseUrl, modelId, modelVersion) contra el evaluador activo del curso (curso o global). Se valida al activar (422 LLM_DEPLOYMENT_KIND_MISMATCH con el modelo esperado) y se revalida en PersonalKeyRouting en cada llamada. Tests EvaluatorModelEquivalenceTest y de activación/enrutamiento.                                                                                                                                                                                                                                                                                 |
| 2026-10-24 | Agente | B12: OpenAPI 4.23.0 (usos nuevos incl. evaluator, SUSPENDED + suspended_*, POST .../probe, GET /me/ai-consumption/credentials, 422 con params.recommended) y ADR-029 con la excepción D1. Tests de enrutamiento/admits por uso, fallback, tope, suspensión/reapertura y breaker ya cubiertos en B3-B10/B16/B17; contract tests en verde. El valor evaluator del contrato lo implementan B13 a B15.                                                                                                                                                                                                                                                |
| 2026-10-24 | Agente | B9: V186 autorizada por la persona ('confirmo'): reason REPEATED_FAILURES + suspended_until/consecutive_failures/backoff_minutes en credential_economic_availability. Las keys personales se cuidan sin el flag global (el flag sigue apagado para las de plataforma); N/10/60 configurables (llm.gateway.personal-keys.*); PersonalKeyRouting no prueba keys suspendidas; GET suma status SUSPENDED + suspended_reason/at/until; nuevo POST /courses/{id}/personal-keys/{function}/probe (Probar del docente, reabre y reinicia la cuenta). Tests: unitarios + PersonalKeySuspensionIT; IT ajustados a S2 (activación por SQL en PersonalKeyIT). |
| 2026-10-24 | Agente | B10: El gasto por key ya queda en ai_call_log (credential_id, cost_usd) y alimenta spentInPeriod: sin migración. Nuevo GET /me/ai-consumption/credentials (MyKeysConsumptionController) con AiCredentialFundsService.ownerCredentialsInPeriod, solo las keys del propio docente. Falta documentarlo en el OpenAPI (B12) y cubrir el endpoint en el IT del gate.                                                                                                                                                                                                                                                                                   |
| 2026-10-24 | Agente | B17: Intento con uso AGENT por dominio (función AGENT o TUTOR heredada) antes de la cadena en ModelInvocationService; ProtectedMentionExecutor no cotiza la etapa del tutor cuando hay key del agente; mismo tope que el tutor vía resolve(). AgentMentionService, RagQueryService y AgentModelResolution sin cambios (recuperación y embeddings siguen con la plataforma). Tests en ModelInvocationPersonalTutorTest y ProtectedMentionExecutorTest.                                                                                                                                                                                             |
| 2026-10-24 | Agente | B18: Cabeza de la #308 sin cambios (1b85d388c); la rama parte de ella. Revisados los cruces: ModelInvocationService (globalFallbacks excluye AGENT; el intento personal va antes y no lo toca), GatewayBudget (tope propio del agente; la llamada personal lo salta con PersonalKeyCall) y ownBreaker (cubre AGENT; PersonalKeyBreakerIsolationTest). V185 sigue libre. No se publicó nada: la PR lleva commits de la #308 hasta que se integre.                                                                                                                                                                                                  |
| 2026-10-24 | Agente | B11: use() deriva los valores permitidos de PersonalKeyUse (422 con allowed); requireCanChange ya cubría los usos por curso. Sin feature flags (S3). Test PersonalKeyControllerTest.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-10-24 | Agente | B16: Rechazo LLM_DEPLOYMENT_FOREIGN_SCOPE en createCandidate (hueco real: aceptaba credencial de un docente), markVerifiedByCalibration y promote (nuevo CalibrationCredentialPort.isPersonalKey, default false). replaceSingle ya rechazaba; tests nuevos de EVALUATOR y de admits() con PLATFORM. Calibración sin otros cambios.                                                                                                                                                                                                                                                                                                                |
| 2026-10-24 | Agente | B8: PersonalKeyUse.visibleToStudents(); resolve() aplica el tope salvo AUTHORING/GENERATOR; personalTutorSpend pasa a personalKeySpend y suma tutor/agent/practical_grader/open_answer_grader con credencial USER. Los correctores no traen alumno, así que no tienen tope. La consulta SQL se prueba en el IT del gate.                                                                                                                                                                                                                                                                                                                          |
| 2026-10-24 | Agente | B7: GatewayOpenAnswerJudge intenta la key personal (setter @Autowired opcional) y cae al modelo OPEN_ANSWER_GRADER/EVALUATOR del sistema; AiCorrectionRefiner no cambia. Tests en GatewayOpenAnswerJudgeTest.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-10-24 | Agente | B6: GatewayPracticalGraderModel intenta la key personal (costo 0, reserva liberada) y cae al modelo del curso; PersonalKeyAttempt pasa a ser genérico (Call<T>). Tests en GatewayPracticalGraderModelTest.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-10-24 | Agente | B5: AUTHORING entra al intento con key personal de ModelInvocationService (AuthoringChangeSetProducer no cambia, usa models.invoke); fallback al modelo del sistema. Test en ModelInvocationPersonalFunctionTest.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-10-24 | Agente | B4: PersonalKeyAttempt (intento con la key personal y fallback al sistema) en ModelInvocationService para MODERATOR; TutorEconomicGate no cotiza etapas con key personal; tests ModelInvocationPersonalClassifierTest y TutorEconomicGateTest.                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-10-24 | Agente | B3: PersonalKeyRouting.resolve(uso, atribución) + admits(atribución, función, key, dueño); GatewayTargetRevision pasa la función. B3b: PersonalKeyBreakerIsolationTest (todas las funciones, incluye AGENT y PRACTICAL_GRADER).                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-10-24 | Agente | B2: PersonalKeyActivationPort.find(curso, uso, docente) reemplaza generator()/tutor(); service, repositorio y cleanup generalizados; la vista lista todos los usos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-10-24 | Agente | B1b: RecommendedModels.admits/recommendedFor; se valida al activar y se rechaza con LLM_DEPLOYMENT_KIND_MISMATCH (sin código nuevo); Candidate suma modelId.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-10-24 | Agente | B1: Usos MODERATOR, AUTHORING, PRACTICAL_GRADER, OPEN_ANSWER_GRADER y AGENT; of(dominio, función); V185 con test de esquema y de upgrade (IT pendiente del gate).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-10-24 | Agente | Anotado el entorno de trabajo del backend: rama sobre la #308, cabeza movida, reglas de `AGENTS.md`, cómo testear con Docker y notas de revisión de la #308. Sin código escrito                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-10-24 | Agente | D7 confirmada: el @agente es un uso propio `agent`, no la key del tutor (S1 reemplazada); B17 y B18 ajustadas. La rama de trabajo parte de la PR #308 (`1b85d388c`). Sin código escrito                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-10-24 | Agente | Plan ajustado: PR #308 analizada (nueva D7 sobre el @agente, B17 y B1 ajustadas, tarea B18); migración V185 autorizada para B1 (A1). Worktree `tpi-llm-personal-key-mas-funciones` creado desde `origin/develop` (`fd0b8a518`); sin código escrito                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-10-24 | Agente | Plan armado a partir de la lectura de `tpi-llm` `develop` (`0080ec457`); decisiones D1 a D6, S1 a S5 y preguntas de backend resueltas. Nada implementado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
