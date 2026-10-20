# Estado y pendientes: generador de preguntas teóricas (front)

> **Fecha de corte:** 2026-10-20.
> **Rama:** `feature/G04-HU92-ai-question-generation`.
> **Propósito:** que cualquier persona o agente que retome el trabajo sepa qué está hecho, qué
> está verificado, qué no, y qué comandos faltan correr. Si este documento contradice el código,
> manda el código; corregí este documento al mismo tiempo.

## 1. Qué está hecho

### 1.1 Commiteado en la rama (sin push)

- `238a013a0` `refactor(G04): usar los tipos del generador del banco de teoricos (HU92)`.
  El generador envía y recibe `SHORT_ANSWER` y `OPEN_ANSWER`. `type_percent` viaja con
  `short_answer` y `open_answer`. La importación al banco es directa, sin traducción.
- `a993651d2` documenta el flujo y el contrato de llm-service (HU92).
- `fec6a7a48` `feat(G04): enviar la cohorte al importar y ruteo de /api/llm para el generador (HU92)`.
  La importación manda `course_cohort_id` (HU91), el corto sin respuesta manda `answers: []`, y el
  proxy de desarrollo tiene la ruta `/api/llm` con identidad de docente.
- `86b4efeb1` documenta el estado y el runbook (este documento y `generador-e2e-local.md`).
- Estos cambios van en la misma ventana de despliegue que el LLM en 4.0.0.
- **Alcance de tipos (decisión del 2026-10-20):** el generador produce 4 de los 15 tipos del banco
  (`MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `OPEN_ANSWER`). Los demás tipos del banco no se
  generan por ahora; el banco sí los maneja en sus propias pantallas.
- `39c91c9c9` `fix(G04): no volver a pedir con los mismos datos despues de un 400 (HU92)`. Ver §1.3.

### 1.3 Reintento y ajuste de pedidos fallidos

Qué ofrece la pantalla del generador ante un pedido `FAILED`:

| Caso                                                                             | Botón "Volver a pedir con los mismos datos" | Botón "Ajustar el pedido"    |
| -------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------- |
| Fallo reintentable (`GENERATION_FAILED`, `ATTEMPTS_EXHAUSTED` o un código nuevo) | Sí                                          | No                           |
| Fallo no reintentable (`INSUFFICIENT_MATERIAL`, `INVALID_REQUEST`)               | No                                          | Sí                           |
| El reintento respondió 400                                                       | **No** (se oculta)                          | Sí, dentro de la explicación |

- Un 400 al reintentar es un rechazo de validación: el cuerpo que se mandó tiene algo que ya no es
  válido (por ejemplo, un documento retirado del curso). Repetir el mismo cuerpo da el mismo 400,
  así que no se ofrece.
- "Ajustar el pedido" carga el formulario con los parámetros del pedido, quita los documentos y los
  rangos de página que ya no existen, y avisa qué se quitó. El envío posterior crea un pedido nuevo,
  con una clave de idempotencia nueva.
- Un rango de página inválido se quita igual que uno que no entra en el documento: una página menor
  que 1, o una página inicial mayor que la final. El documento se conserva sin rango.
- La regla de "reintentable" está en `NON_RETRYABLE_FAILURES` (`question-generator.rules.ts`). Es una
  lista: un código nuevo del LLM cae como reintentable por defecto.
- Un reintento que se rechaza con 400 no se vuelve a ofrecer para ese pedido. Si el profesor sigue
  otro pedido, la explicación se limpia.
- **Curso sin documentos (decidido):** "Ajustar el pedido" no se ofrece. Si el curso no tiene
  documentos, la página reemplaza el bloque del generador por el estado vacío ("Este curso no tiene
  material para generar preguntas"). Ese bloque incluye el formulario y la explicación del fallo, así
  que el profesor no ve ninguno de los dos botones. Ajustar no tendría sentido: quitar los documentos
  que ya no existen dejaría un pedido sin material con el que generar. El historial de pedidos sigue
  visible.

### 1.2 Sin commitear

Nada. Todo el código del front está en la rama.

| Archivo                                                    | Cambio                                                                                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `proxy.conf.json`                                          | Entrada `/api/llm` → `localhost:8007`, con identidad fija de docente de desarrollo (`PROFESSOR`, UUID `3f0c2a7e-…`)                     |
| `…/data-access/question-import.ts`                         | `ItemOrigin.courseCohortId` opcional. `toImportedItem` recibe la cohorte. El corto sin respuesta manda `answers: []` en lugar de `['']` |
| `…/pages/draft-review-page/draft-review-page.component.ts` | Pasa `this.cohortId()` a `toImportedItem` (HU91: sugerencias de corrección de abiertos)                                                 |
| `…/question-generator.flow.spec.ts`                        | Espera `course_cohort_id` en el origen de cada importación                                                                              |
| `…/data-access/question-import.spec.ts`                    | Casos nuevos: cohorte presente, respuesta corta vacía, y el wire con `course_cohort_id`                                                 |
| `docs/generador-e2e-local.md`                              | Runbook para levantar el flujo E2E en local                                                                                             |
| `docs/estado-y-pendientes.md`                              | Este documento                                                                                                                          |

## 2. Qué está verificado y qué no

| Verificación                                                         | Resultado                                                                                                                                                                                                                                                                                                                             | Fuente                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `npm run verify`, última corrida completa                            | **FALLA** (exit 1). Lint: 0 errores y 47 warnings. Prettier, `check:tokens`, `check:ui-kit` y `check:commits`: OK. Tests: 10.731 pasan y **4 fallan**, todos en `courses/pages/attendance/attendance-history-page/attendance-history-page.component.spec.ts`. **No son de este cambio**; ese archivo no tiene modificaciones nuestras | `fe-verify-5.log`                     |
| `launch-flow-short-command.spec.ts`                                  | Inestable: falló en una corrida y pasó en la siguiente                                                                                                                                                                                                                                                                                | `fe-verify-4.log` / `fe-verify-5.log` |
| Specs tocados en esta última tanda                                   | `question-import.spec.ts` y `question-generator.flow.spec.ts` **pasan** (`ng test --no-watch --include …`)                                                                                                                                                                                                                            | Corrida dirigida, 2 archivos          |
| Prettier                                                             | En verde sobre los archivos tocados                                                                                                                                                                                                                                                                                                   | Corrida dirigida                      |
| Cruce de validadores con el banco                                    | 55 tests en verde en teóricos (ver §4)                                                                                                                                                                                                                                                                                                | `teoricos-cross.log`                  |
| Specs de la página del generador y de la revisión (tras `39c91c9c9`) | **75 de 75 pasan** (`ng test --no-watch --include …`, 2 archivos). Prettier en verde sobre los archivos tocados                                                                                                                                                                                                                       | Corrida dirigida, `fix-final.log`     |

**Nota:** tras el cambio de rangos inválidos al ajustar, `question-generator.rules.spec.ts` pasa
62 de 62 y los specs de la página del generador pasan 60 de 60 (corrida dirigida, `fix-rules.log`
y `fix-pages-range.log`). La corrida completa de `npm run verify` es anterior a esa tanda. Hay
que volver a correrla. Los 4 tests de attendance fallan igual que antes, y no los tocamos.

## 3. Pendientes del front

1. **Correr `npm run verify` completo** con más memoria (`NODE_OPTIONS=--max-old-space-size=8192`).
   Hay que resolver o justificar los 4 tests de attendance antes de decir que el gate está verde.
2. **Push y PR:** los hace una persona, no el agente. Antes, conviene que el PR diga que el LLM
   y el front se despliegan juntos.
3. **E2E** con el runbook `docs/generador-e2e-local.md`. Nadie lo corrió todavía.
4. **Servicio de cursos (Tema 02):** sin él no hay cohortes en el front. Es un repo aparte.
5. **Test lento de `question-generator.flow.spec.ts`:** en una corrida completa de los specs dio
   timeout de 5 s (lo reportó la review de Carrión). Corrido solo pasa, y no lo pudimos reproducir.
   No se sube el timeout para taparlo: hay que ver qué espera el test.

## 4. Lo que no se probó de punta a punta

- **Flujo completo** front → LLM (perfil `dev`, productor `demo`) → banco de teóricos
  (importación con `origin`). Pendiente.
- **Cruce de validadores:** corrido en teóricos con el formato exacto que manda
  `toImportedItem`. Es prueba de contrato, no de integración.

## 5. Comandos que faltan

```bash
# Front: gate completo (máquina con memoria suficiente)
NODE_OPTIONS=--max-old-space-size=8192 npm run verify

# Front: specs de la importación y del flujo
npx ng test --no-watch --include "src/app/features/challenges/theoretical-challenges/{data-access/question-import,question-generator.flow}.spec.ts"
```

LLM y teóricos: ver `LLM/tpi-llm/docs/estado-y-pendientes.md`.
