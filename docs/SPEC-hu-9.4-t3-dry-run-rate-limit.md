# SPEC: HU-9.4-T3 — Deshabilitar “Probar” con motivo y tiempo de espera

> **Histórico:** este SPEC describe el dry-run de «Ejecución y límites» (HU-9.2-T8 / HU-9.4). La #1436 sacó de la pantalla la sección «Probar y publicar» (`dry-run-panel`, `dry-run-section`) y la #1512 (issue #1454) borró el resto del código (`auto-grading/data-access/dry-run/`) y las claves `autoGrading.dryRun.*`; después se quitaron también los textos `errors.byCode.SANDBOX_DRY_RUN_*`. Nada de lo que sigue describe el front actual; la implementación queda en el historial de Git.

## 1. Contexto y Objetivos

- **Tarea Taiga**: #9972 — HU-9.4-T3 Deshabilitar “Probar” con el motivo y el tiempo de espera
- **User Story**: G08 - HU-9.4 Límite de pruebas por desafío
- **Dependencias**: HU-9.2-T8 (dry-run base y polling) y HU-9.4-T2 (endpoint responde 429 con `Retry-After` y códigos de dominio).
- **Problema actual**: En HU-9.2-T8, cualquier error 429 recibido al iniciar el dry-run se modelaba como un error genérico (`phase: 'failed'`, `DryRunError`). El botón volvía a quedar habilitado de inmediato y el usuario no disponía de una cuenta regresiva visible ni de un bloqueo temporal preventivo.
- **Objetivo**: Modelar el 429 como un **estado recuperable del formulario**, deshabilitando el botón de prueba durante el tiempo indicado por el servidor, mostrando el motivo exacto (`DRY_RUN_RATE_LIMITED` o `DRY_RUN_IN_PROGRESS`) junto a una cuenta regresiva segundo a segundo, y limpiando automáticamente el bloqueo al expirar el plazo para permitir un nuevo intento.

---

## 2. Contrato y Códigos HTTP 429

El backend responde ante rechazos de límite con HTTP `429 Too Many Requests`, cabecera `Retry-After: <segundos>` (entero $\ge 1$) y cuerpo RFC 9457 `application/problem+json`:

1. **`DRY_RUN_RATE_LIMITED`**:
   - Superó el límite de pruebas por ventana de tiempo (por hora) en el desafío.
   - Motivo para el usuario:
     - `es.json`: `"Límite de pruebas alcanzado. Podés volver a probar en {{ seconds }} s."`
     - `en.json`: `"Test limit reached. You can try again in {{ seconds }} s."`
2. **`DRY_RUN_IN_PROGRESS`**:
   - Hay otra prueba de solución modelo en ejecución para el mismo desafío.
   - Motivo para el usuario:
     - `es.json`: `"Hay una prueba en curso. Podés volver a probar en {{ seconds }} s."`
     - `en.json`: `"A run is already in progress. You can try again in {{ seconds }} s."`

### Extracción de `retry_after` y código

Se analiza de forma defensiva tanto en `HttpErrorResponse` (cabeceras `Retry-After` o `retry-after`) como en el cuerpo del problema (`ApiError.problem` / `HttpErrorResponse.error`), contemplando:

- `headers.get('Retry-After')`
- `problem.params?.retryAfterSeconds` o `problem.params?.retry_after`
- `problem.retryAfterSeconds` o `problem.retry_after`
- Código de discriminación en `problem.code` o deducido de `problem.type`. Si no viene especificado en 429, se asume `DRY_RUN_RATE_LIMITED` por defecto.
- El valor de `retry_after` se normaliza a un entero $\ge 1$.

---

## 3. Arquitectura y Componentes Involucrados

### 3.1. Reloj Inyectable (`DRY_RUN_CLOCK`)

- Se define el token `DRY_RUN_CLOCK` en `dry-run-clock.token.ts` con la interfaz:
  ```typescript
  export interface DryRunClock {
    readonly now: () => number;
    readonly timer: (dueTime: number | Date, period?: number) => Observable<number>;
  }
  ```
- Implementación por defecto:
  ```typescript
  export const DEFAULT_DRY_RUN_CLOCK: DryRunClock = {
    now: () => Date.now(),
    timer: (due, period) => (period !== undefined ? timer(due, period) : timer(due)),
  };
  ```
- En tests unitarios sin `TestBed`, se inyecta o se utiliza `vi.useFakeTimers()` sobre los temporizadores estándar, o bien un mock explícito para control fino.

### 3.2. Estado del Store (`DryRunCooldown` y `DryRunState`)

- Se introduce `DryRunCooldown` en `dry-run.store-slice.ts`:
  ```typescript
  export interface DryRunCooldown {
    readonly code: 'DRY_RUN_RATE_LIMITED' | 'DRY_RUN_IN_PROGRESS';
    readonly retryAfterSeconds: number;
    readonly remainingSeconds: number;
    readonly expiresAt: number;
  }
  ```
- En `DryRunState`:
  ```typescript
  export interface DryRunState {
    readonly phase: DryRunPhase;
    readonly dryRunId: string | null;
    readonly sentConfigHash: string | null;
    readonly sentYaml: string | null;
    readonly result: DryRunResult | null;
    readonly error: DryRunError | null;
    readonly startedAt: number | null;
    readonly cooldown: DryRunCooldown | null;
  }
  ```
- En `DryRunDisabledReason`:
  Se incorporan los motivos `'rateLimited'` e `'inProgress'`.
  ```typescript
  export type DryRunDisabledReason =
    | 'noProfile'
    | 'yamlInvalid'
    | 'noCards'
    | 'cardErrors'
    | 'sandboxInvalid'
    | 'noTarget'
    | 'inFlight'
    | 'rateLimited'
    | 'inProgress';
  ```

### 3.3. Transición de Estados y Cuenta Regresiva

1. Al recibir un 429 en `service.start()`:
   - Se cancela cualquier suscripción previa de cooldown o polling.
   - `phase` pasa a `'idle'`.
   - `error` pasa a `null` (no se trata como fallo genérico).
   - Se almacena `cooldown` con `code`, `retryAfterSeconds`, `remainingSeconds` y `expiresAt = clock.now() + seconds * 1000`.
   - Se inicia una suscripción al reloj (`clock.timer(1000, 1000)`):
     - En cada segundo transcurrido, se recalcula `remainingSeconds = Math.max(0, Math.ceil((expiresAt - clock.now()) / 1000))`.
     - Si `remainingSeconds <= 0`: se cancela el timer y se actualiza el estado a `cooldown: null`.
2. Si un nuevo request recibe 429:
   - Se reemplaza el cooldown anterior con el nuevo header y se reinicia la cuenta.
3. Si un request responde 202:
   - Se limpia cualquier cooldown pendiente.
4. Al llamar a `resetDryRun()` o destruirse el store (`DestroyRef`):
   - Se cancela y desuscribe el timer del cooldown.

### 3.4. Presentación (`DryRunPanelComponent`)

- El botón de inicio (`data-testid="dry-run-start"`) permanece deshabilitado mientras `disabledReason() !== null`.
- Se expone `reasonParams` computado:
  - Cuando el motivo es `rateLimited` o `inProgress`, contiene `{ seconds: remainingSeconds }`.
- El mensaje con el motivo y la cuenta regresiva se renderiza en `<generic-text size="sm" data-testid="dry-run-reason" [id]="reasonId">`.
- El botón incluye `[attr.aria-describedby]="reasonKey() ? reasonId : null"`.
- Se añade `aria-live="polite"` en el contenedor del motivo o estado para anunciar los cambios de bloqueo y expiración a tecnologías de asistencia.

---

## 4. Estrategia de Pruebas

Siguiendo la exigencia de la tarea y la metodología SDD:

1. **Store Specs (sin `TestBed`)**:
   - `rateLimited` por ventana bloquea con `DRY_RUN_RATE_LIMITED` y desactiva el botón.
   - `inProgress` bloquea con `DRY_RUN_IN_PROGRESS` y desactiva el botón.
   - Cuenta regresiva avanza segundo a segundo.
   - Al llegar a cero se limpia el bloqueo local y el botón vuelve a estar habilitado.
   - Nuevo 429 reemplaza el plazo con el nuevo header.
   - Respuesta 202 limpia un bloqueo expirado y avanza a polling.
2. **Component Specs**:
   - Verificación de que el motivo es texto visible para ambos códigos.
   - Verificación de que el botón referencia el motivo mediante `aria-describedby`.
   - Anuncio accesible de los cambios de estado.
3. **Casos Borde y de Error**:
   - Falta de cabecera `Retry-After` (fallback seguro a 1s).
   - `Retry-After` con valor 0 o negativo (normalizado a mínimo 1s).
   - Destrucción del componente cancela el timer sin fugas de memoria.
   - Reset del store limpia el bloqueo inmediatamente.
