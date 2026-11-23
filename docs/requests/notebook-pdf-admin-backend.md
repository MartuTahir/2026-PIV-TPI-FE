# SDD (backend): resúmenes en PDF del cuaderno, lo que la configuración necesita de `tpi-llm`

|                       |                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Repositorio**       | `tpi-llm` (`llm-service`)                                                                                      |
| **Revisado sobre**    | `origin/develop` `5a010628a` (2026-11-23), OpenAPI 4.131.0; `tpi-system-compose` `main` `e90bc37` (2026-11-23) |
| **Diseño de origen**  | SDD 22 (`docs/03-capacidades-de-ia/rag-e-ingesta/22-sdd-cuaderno-resumen-pdf.md`), D13, D14, Q11, Q12, §14     |
| **Front relacionado** | [`docs/SPEC-admin-notebook-pdf-settings.md`](../SPEC-admin-notebook-pdf-settings.md)                           |
| **Tipo de cambio**    | Aditivo en el contrato; un cambio de despliegue (B0)                                                           |

El front suma la sección «Resúmenes en PDF» en la pestaña Cuaderno del ADMIN sobre
`GET`/`PUT /admin/notebook/settings/pdf`, que ya existen. **La pantalla funciona con el contrato actual.** Estos
pedidos cierran los casos en los que la configuración dice «prendido» y el alumno no puede crear el PDF. El front
trata todos los campos nuevos como opcionales, así que se pueden publicar en cualquier orden.

---

## 1. Cómo se decide hoy si un alumno puede crear un PDF

Para que el alumno pueda crear un PDF, tienen que estar prendidas tres llaves, en este orden:

| #   | Llave                                                 | Dónde vive                                                  | Quién la cambia                                          | Default                                              |
| --- | ----------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| 1   | Bandera del servicio `llm.agent.notebook.pdf.enabled` | `application.yml:903` ← `LLM_NOTEBOOK_PDF_ENABLED`          | Operación (despliegue)                                   | `false`                                              |
| 2   | `pdf_enabled` de la organización                      | `llm.notebook_platform_settings.pdf_enabled` (V331)         | ADMIN, `PUT /admin/notebook/settings/pdf`                | `false` (sin fila: `fallback = Platform(false, 10)`) |
| 3   | `pdf_enabled` del curso                               | `llm.notebook_course_settings.pdf_enabled` (V331, nullable) | Docente, `PUT /courses/{id}/agent/notebook/settings/pdf` | `null` (toma la organización)                        |

Dónde se combinan:

- `NotebookPdfSettingsService.resolve()` combina **solo 2 y 3**:
  `enabled = platform.pdfEnabled() && !FALSE.equals(stored.pdfEnabled())`.
- `NotebookPdfService.status()` (lo que va en `GET /courses/{id}/agent/notebook` → `pdf.enabled`) combina
  **1, 2 y 3**: `properties.enabled() && rules.enabled()`.
- `NotebookPdfService.enabledRules()` (usado por `request` y `retryGeneration`) lanza 409
  `LLM_NOTEBOOK_PDF_DISABLED` si falla cualquiera de las tres, **siempre con el mismo mensaje**: «El curso no
  permite crear resúmenes en PDF».
- `download()` no mira ninguna llave: un PDF ya generado se sigue descargando aunque se apague (correcto).
- `NotebookPdfWorker` depende de `llm.agent.notebook.enabled` (`@ConditionalOnProperty`), no de la bandera del
  PDF: un trabajo ya encolado termina aunque se apague la bandera después (aceptable; documentarlo).

## 2. Primer hueco, analizado de nuevo: la bandera del servicio no se puede prender en ningún ambiente

### 2.1 Evidencia

| Lugar                                                    | ¿Pasa `LLM_NOTEBOOK_PDF_ENABLED`? | Detalle                                                                                                                             |
| -------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `compose.yaml` (local), servicio `llm-service`           | **No**                            | `environment:` lista cada variable a mano; no hay `env_file`. Sí pasa `LLM_NOTEBOOK_ENABLED` (línea 87)                             |
| `compose.server.yaml` (servidor), servicio `llm-service` | **No**                            | Mismo esquema, sin `env_file`. Sí pasa `LLM_NOTEBOOK_ENABLED` (línea 110). `SPRING_PROFILES_ACTIVE=prod`                            |
| `application-prod.yml`                                   | **No**                            | No menciona el cuaderno ni el PDF                                                                                                   |
| Vault (ADR-027)                                          | **No**                            | Solo guarda credenciales (`LLM_CREDENTIALS_STORE: vault`), no propiedades                                                           |
| `tpi-system-compose` (`main`, actualizado)               | **No**                            | Ninguna variable `LLM_NOTEBOOK*`; el `llm-service` no se levanta desde ahí                                                          |
| Historia                                                 | —                                 | La variable solo existe en `application.yml`, desde `7fa3cc1de` (2026-11-22, «wip(cuaderno): PDF renderer, worker and controllers») |

Como docker compose solo le pasa al contenedor las variables de `environment:`, **agregar
`LLM_NOTEBOOK_PDF_ENABLED=true` al `.env` del servidor no tiene efecto**. Hoy la bandera vale `false` en todos los
ambientes y nadie puede prenderla sin cambiar el compose. Ya pasó lo mismo con el cuaderno: `b1cd4e643`
(2026-11-16, «chore(agente): permitir activar el cuaderno por entorno») agregó `LLM_NOTEBOOK_ENABLED` a los dos
compose.

### 2.2 Qué ve cada persona hoy, aunque el ADMIN y el docente lo prendan

| Persona                                 | Pantalla                              | Qué ve                                                                                             | ¿Es verdad?                 |
| --------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------- |
| ADMIN                                   | Cuaderno → Resúmenes en PDF           | `pdf_enabled: true`, 200 al guardar                                                                | No: no rige                 |
| Docente                                 | Cuaderno del curso → Resúmenes en PDF | Sin el aviso «La institución apagó los PDF», interruptor prendido, `effective.pdf_enabled: true`   | No: no rige                 |
| Alumno                                  | Cuaderno → panel Resumen              | «Crear PDF» deshabilitado con «Los PDF no están habilitados en este curso.» (`pdf.enabled: false`) | Sí, pero culpa al curso     |
| Alumno (con `/pdf` o un pedido directo) | —                                     | 409 `LLM_NOTEBOOK_PDF_DISABLED`, «El curso no permite crear resúmenes en PDF»                      | Sí, con la causa equivocada |

Nadie desde la configuración puede saber por qué no funciona. Este es el caso de tu reporte, y va a pasar aunque
el front ya tenga la pantalla del ADMIN.

## 3. Pedidos

### B0 — Pasar la bandera al contenedor (despliegue, bloqueante)

En `compose.yaml` y `compose.server.yaml`, servicio `llm-service`, junto a `LLM_NOTEBOOK_ENABLED`:

```yaml
# Resumen en PDF del cuaderno (SDD 22): apagado por defecto; además rigen el ADMIN y el docente.
LLM_NOTEBOOK_PDF_ENABLED: '${LLM_NOTEBOOK_PDF_ENABLED:-false}'
```

(En `compose.yaml` sin comillas, igual que la línea de al lado.) Con el default en `false` no cambia ningún
ambiente. Después: `LLM_NOTEBOOK_PDF_ENABLED=true` en el `.env` de cada ambiente donde el PDF tenga que
funcionar, y reiniciar `llm-service`. Conviene pasar también `LLM_NOTEBOOK_PDF_TECHNICAL_MAX_PAGES` y
`LLM_NOTEBOOK_PDF_DEFAULT_MAX_PAGES`, con el mismo esquema, si se quiere poder ajustarlos por ambiente.

**Cómo probarlo:** `docker compose -f compose.server.yaml config | grep LLM_NOTEBOOK_PDF` muestra la variable; con
ADMIN y docente prendidos, `GET /courses/{id}/agent/notebook` responde `pdf.enabled: true`.

### B1 — Informar la bandera en la configuración (`service_enabled`)

Sumar `service_enabled: boolean` (solo lectura) = `NotebookPdfProperties.enabled()` a:

- `PlatformView` (`GET`/`PUT /admin/notebook/settings/pdf`);
- `CourseView` (`GET`/`PUT /courses/{courseId}/agent/notebook/settings/pdf`).

Decisiones:

- **No** se mezcla en `effective.pdf_enabled`: `effective` describe lo que configuraron las personas, y el front
  necesita distinguir «lo apagó la institución» de «el servicio no lo tiene» para dar el aviso correcto.
- Si viene en el body de un `PUT`, se ignora. A verificar: `PUT /admin/notebook/settings` rechaza campos
  desconocidos con 400; si `/pdf` hereda esa configuración de Jackson, el request tiene que declarar el campo
  como ignorado (o el front no lo manda, que es lo que hace: `pdfValuesOf`).
- Implementación: `NotebookPdfSettingsController` recibe `NotebookPdfProperties` (o el servicio lo agrega a su
  `CourseView`/un `PlatformView` propio) y lo copia en las dos vistas.

### B1b — Decir la causa del 409 (`params.reason`)

`enabledRules()` hoy no distingue las tres llaves. Se pide:

| Caso                         | `params.reason` | `detail`                                                    |
| ---------------------------- | --------------- | ----------------------------------------------------------- |
| Bandera del servicio apagada | `SERVICE`       | «Los resúmenes en PDF no están disponibles en este momento» |
| Organización apagada         | `ORGANIZATION`  | «La institución no permite crear resúmenes en PDF»          |
| Curso apagado                | `COURSE`        | «El curso no permite crear resúmenes en PDF»                |

Mismo código (`LLM_NOTEBOOK_PDF_DISABLED`) y mismo estado (409): es aditivo. Opcional, en la misma línea:
`pdf.disabled_reason` (nullable) en `GET /courses/{id}/agent/notebook`, para que el alumno lea la causa sin tener
que intentar crear el PDF.

### B2 — Validar el máximo de hojas contra la guarda técnica y exponerla (`technical_max_pages`)

**Problema.** `updatePlatform` solo valida `pdf_max_pages >= 1`; con la key del docente, `apply()` no tiene techo.
Al crear, `requirePages()` usa `min(courseMax, technical)` y responde 422 `field=pages` `params.max=100`. Entonces
la configuración puede decir «500 hojas» y el alumno no puede pasar de 100.

**Pedido.**

1. `PUT /admin/notebook/settings/pdf`: 422 `VALIDATION_ERROR`, `field=pdf_max_pages`,
   `params = {min: 1, max: technical-max-pages}` si se pasa.
2. `PUT /courses/{courseId}/agent/notebook/settings/pdf`: la misma regla con cualquier key. Con la de la
   institución ya rige además el máximo de la organización, que queda menor o igual.
3. `technical_max_pages: integer` (solo lectura) en `PlatformView` y `CourseView`.
4. Filas ya guardadas por encima de 100: no se migran; `resolve()` puede seguir devolviéndolas porque
   `requirePages()` recorta igual. Alternativa: recortar en `resolve()` para que `effective` diga la verdad.

### B3 — Quién y cuándo guardó lo de la organización — opcional

`savePlatform` ya escribe `updated_by` y `updated_at` en `notebook_platform_settings`, pero la vista del PDF no
los devuelve. Como la fila es compartida con el resto del cuaderno, el valor refleja el último guardado de
cualquiera de las dos secciones. Si eso no sirve para auditar, no hace falta hacerlo.

## 4. Contrato propuesto (aditivo, 4.13x.0)

```yaml
NotebookPlatformPdfSettings:
  type: object
  required: [pdf_enabled, pdf_max_pages]
  properties:
    pdf_enabled: { type: boolean }
    pdf_max_pages: { type: integer, minimum: 1 }
    service_enabled: { type: boolean, readOnly: true } # B1
    technical_max_pages: { type: integer, readOnly: true } # B2
    updated_at: { type: string, format: date-time, nullable: true, readOnly: true } # B3
    updated_by: { type: string, format: uuid, nullable: true, readOnly: true } # B3
NotebookCoursePdfSettings:
  # suma, de solo lectura:
  service_enabled: { type: boolean } # B1
  technical_max_pages: { type: integer } # B2
# 409 LLM_NOTEBOOK_PDF_DISABLED suma params.reason: SERVICE | ORGANIZATION | COURSE    # B1b
# 422 en los dos PUT /pdf: field=pdf_max_pages, params.max = technical_max_pages       # B2
```

## 5. Tests sugeridos

- `NotebookPdfSettingsControllerTest`: `service_enabled` refleja la bandera (true/false) en las dos vistas;
  `technical_max_pages` presente; `PUT` admin con 101 → 422 `field=pdf_max_pages` `params.max=100`; `PUT`
  docente (key TEACHER) con 101 → 422.
- `NotebookPdfServiceTest`: `request` y `retryGeneration` con cada llave apagada → 409 con el `reason` que
  corresponde, en este orden de precedencia: `SERVICE`, `ORGANIZATION`, `COURSE`.
- Contrato: la changelog de la OpenAPI y el `snapshot` del contrato, si existe.

## 6. Lo que ya está bien y el front da por hecho

- `PUT /admin/notebook/settings/pdf` exige los dos campos (422 con `field`).
- Si la organización nunca guardó el cuaderno, el `PUT /pdf` lo guarda con lo que rige hoy (`institutionRows.save(fallback)`).
- `PUT /admin/notebook/settings` no pisa las columnas del PDF: el upsert de `JdbcNotebookInstitutionSettings`
  solo actualiza sus columnas.
- Permisos `llm.catalog.read` / `llm.catalog.write` (rol legado ADMIN), los mismos que la pestaña Cuaderno.
- El docente con la key de la institución no puede prender lo que apagó el ADMIN ni subir por encima (D14).

## 7. Prioridad

| Pedido | Bloquea                                     | Prioridad                                                |
| ------ | ------------------------------------------- | -------------------------------------------------------- |
| B0     | Que el PDF funcione en cualquier ambiente   | **Alta: sin esto nada de la configuración tiene efecto** |
| B1     | Que el ADMIN y el docente sepan que no rige | Alta                                                     |
| B1b    | Que el alumno lea la causa real             | Media                                                    |
| B2     | Que el máximo configurado sea alcanzable    | Media                                                    |
| B3     | Auditoría en pantalla                       | Baja                                                     |
