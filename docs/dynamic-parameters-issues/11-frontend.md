# [T12 · Backoffice FE] feat(admin): crear parámetros desde el catálogo declarado por los microservicios

> **Cómo usar este archivo.** Pegá en la issue todo lo que está debajo de la línea `---`. Lo de arriba es para quien la envía. Es una **issue interna**: se escribe para que la pueda implementar una persona o un agente de IA sin preguntar.

| Dato                    | Valor                                                       |
| ----------------------- | ----------------------------------------------------------- |
| **Repo destino**        | `2026-P4-FE/2026-PIV-TPI-FE` (nueva issue)                  |
| **Etiquetas sugeridas** | `feature`, `admin`, `parameters`, `ui`                      |
| **Contrato**            | **[enlace a la copia en `tpi-backoffice/docs/Contracts/`]** |

---

## Resumen

El botón "Crear parámetro" **ya funciona** de punta a punta (drawer + `POST /api/backoffice/parameters`). Falta (1) corregir la lista de microservicios, completar las reglas del formulario y mostrar chips, que **no dependen de nadie**, y (2) elegir un parámetro del catálogo declarado por los micros, que **depende** de `GET /parameters/capabilities` de Backoffice.

> **Si sos un agente de IA:** antes de tocar un template o un `.css` leé `docs/design/SKILL.md` y `docs/skills/accessibility/SKILL.md`. Solo componentes de `@2026-p4-fe/ui`, tokens `--tpi-*`, textos en `es.json` **y** `en.json`, TypeScript sin `any`, `inject()`, signals con `readonly`, `OnPush`. **No hagas `ng build`**: verificá con `npm run check:fast`.

## Estado actual (verificado)

| Pieza                                                         | Archivo                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Botón y página                                                | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/` |
| Drawer de alta                                                | `.../01-parameters-catalog/ui/parameter-create-drawer/`                             |
| Servicio (`createParameter`, `parametersResource`)            | `.../01-parameters-catalog/data-access/parameters.service.ts`                       |
| Modelos de alta y lista de micros (`OWNER_MICROSERVICE_KEYS`) | `.../01-parameters-catalog/data-access/parameter-definition-creation.models.ts`     |
| Modelo del parámetro de la lista                              | `.../01-parameters-catalog/data-access/global-parameter.model.ts`                   |
| Nadie llama a `GET /parameters/definitions`                   | —                                                                                   |

## Fase 1 — sin depender de nadie

### 1.1 Alinear la lista de micros con la base

`OWNER_MICROSERVICE_KEYS` usa valores que **no coinciden** con las semillas de Backoffice (`V35`):

| Hoy en el FE      | Tiene que ser   |
| ----------------- | --------------- |
| `T05_PRACTICALS`  | `T05_PRACTICES` |
| `T09_MARKETPLACE` | `T09_MARKET`    |

El resto coincide (`T01_USERS`, `T02_COURSES`, `T03_CHALLENGES`, `T07_LLM`, `T08_ACCOUNTING`, `T10_ROADMAP`, `T12_BACKOFFICE`). Cambien el `value`; las claves i18n (`labelKey`) pueden quedar igual. Actualicen el spec del drawer.

### 1.2 Reglas de `STRING` y `ARRAY` en el drawer

Hoy el drawer arma `{ min, max }` para números y JSON libre para `OBJECT` y `ARRAY`. Agreguen:

- `STRING`: `min_length`, `max_length`, `pattern` (y `allow_blank`).
- `ARRAY`: `min_items`, `max_items`.

Las claves de `validation_rules` van **siempre en `snake_case`**. Validen localmente (enteros no negativos, `min_length` ≤ `max_length`, `pattern` es una expresión regular válida) con el mismo estilo de mensajes que el resto del formulario. Textos nuevos en `es.json` y `en.json` bajo `admin.backoffice.parameters.create.*`.

### 1.3 Chips en la tarjeta del parámetro

"Dinámico" y "Sin respaldo del micro", con el kit (`GenericBadge`). Si falta una variante, `npm run ui-kit:issue` y se usa la más cercana mientras tanto, con `ui-kit#N`.

Mientras el backend no devuelva los campos nuevos, el FE **deduce** `dynamic`: la clave no empieza con `PAR-` ni `SYS-`. `origin` no se puede deducir: se muestra el chip "Sin respaldo del micro" recién en la fase 2.

> **Cuidado con el mapeo.** `ParametersService` lee `GET /parameters` **sin conversión de mayúsculas** y mapea a mano los campos que vienen en `snake_case` (`toGlobalParameter`). **Un campo nuevo del DTO que no se agregue a `WireParameter` y a `toGlobalParameter` se pierde sin avisar.**

## Fase 2 — depende de `GET /parameters/capabilities`

Lo que devuelve Backoffice (en `snake_case`, leer con `skipCaseConversion()`):

```json
{
  "owner_microservice": "T10_ROADMAP",
  "catalog_version": 3,
  "parameters": [
    {
      "param_key": "t10.unit.characters_limit",
      "name": "Límite de personajes por unidad",
      "description": "Cantidad máxima de personajes que se pueden elegir en una unidad",
      "parameter_type": "COURSE",
      "value_type": "INTEGER",
      "default_value": 6,
      "validation_rules": { "min": 1, "max": 12 },
      "readiness": "READY",
      "status": "OFFERED",
      "drift": false
    }
  ],
  "rejected": [{ "param_key": "t10.bad key", "code": "INVALID_KEY" }]
}
```

### 2.1 Servicio

Un método nuevo en `ParametersService` (o un servicio nuevo en `data-access/`) que cree un `httpResource` con `HttpGenericService.resource()`, **con `context: skipCaseConversion()`**, parametrizado por el micro elegido. Nada de `subscribe` manual.

### 2.2 Selector y formulario

- Selector de capacidades por micro, con búsqueda.
- Al elegir una capacidad, el formulario se **precarga y se bloquea**: clave, nombre, descripción, tipo, ámbito y reglas. **El ADMIN solo edita el valor inicial**, dentro de las reglas.
- El valor inicial por defecto es `default_value` de la capacidad.
- Opción visible "Crear uno libre" para el caso sin capacidad (**decisión D2**): se crea igual y la tarjeta muestra "Sin respaldo del micro".
- `name` y `description` de la capacidad vienen **en español del micro** y se muestran tal cual, **sin pasar por i18n**.
- Estado vacío cuando el micro no declaró nada: explicarlo y ofrecer el alta libre.

### 2.3 Chips

| Chip                        | Se muestra cuando     |
| --------------------------- | --------------------- |
| "Dinámico"                  | `dynamic = true`      |
| "Sin respaldo del micro"    | `origin = MANUAL`     |
| "Pendiente en {micro}"      | `readiness = PLANNED` |
| "Difiere de lo que declaró" | `drift = true`        |

Un parámetro `PLANNED` **se puede activar** (decisión D3), con el chip de aviso.

### 2.4 Errores del micro

Mostrar `rejected[]` del micro seleccionado en un `GenericCallout`, para que el ADMIN vea qué no se aceptó y por qué. Si el alta responde `400` con `CAPABILITY_MISMATCH`, mostrar un mensaje claro y no el texto crudo del backend.

## Accesibilidad y diseño

Cumplir `docs/skills/accessibility/SKILL.md`: todo con teclado, foco visible, `aria-label` traducido en controles sin texto, el color no es la única señal (los chips llevan texto), `GenericDrawer` con `OverlayFocusDirective`. Los chips del estado de un parámetro también se anuncian a un lector de pantalla.

## Pruebas

| Caso                                                                 | Esperado                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| La lista de micros                                                   | Contiene `T05_PRACTICES` y `T09_MARKET`, no los viejos            |
| Drawer con `STRING` y reglas inválidas (`min_length` > `max_length`) | Error de validación y no emite `created`                          |
| Drawer con `ARRAY` y `min_items`/`max_items`                         | `validation_rules` en `snake_case` en el payload                  |
| Una clave sin `PAR-` ni `SYS-`                                       | Chip "Dinámico"                                                   |
| Capacidad `READY` elegida                                            | Formulario bloqueado; solo se edita el valor inicial              |
| Capacidad `PLANNED` elegida                                          | Se puede crear; chip "Pendiente en {micro}"                       |
| Micro sin capacidades                                                | Estado vacío con el alta libre                                    |
| `rejected[]` con entradas                                            | Callout con el motivo                                             |
| Cambio de idioma                                                     | Los textos nuevos existen en `es` y `en` (`dictionaries.spec.ts`) |

## Criterios de aceptación

A4, A5, A10 y A15 del contrato. `npm run verify` en verde antes de abrir el PR.

## Fuera de alcance

Edición de overrides por curso (los guarda Cursos, T02).
