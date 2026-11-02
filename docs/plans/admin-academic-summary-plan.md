# Plan de implementación: resumen académico administrativo

## Objetivo

Diseñar e implementar una vista administrativa para supervisar el conjunto de cursos de la organización con indicadores agregados que ayuden a decidir dónde revisar o coordinar acciones. No debe convertirse en una segunda vista de seguimiento individual docente. La autorización se define mediante permisos/capacidades efectivas.

Este plan describe el frontend. Los contratos que usa ya existen en el código; lo que falta confirmar con backend se lista en "Fase 0". No autoriza mostrar datos personales.

## Hallazgos verificados en el frontend

- `reports/teacher` y `reports/teacher/:courseId` montan `TeacherPanelPageComponent`. La primera usa el guard `openTeacherPanel` (composición de `viewTeacherPanel` y `viewPlatformTeacherPanel`); la segunda, `viewTeacherPanel`. Las pruebas están en `src/app/features/admin/admin.routes.spec.ts`.
- `teacherPanelEndpoint(courseId)` usa `GET /backoffice/reports/courses/{courseId}/teacher`; `PLATFORM_TEACHER_PANEL_ENDPOINT` usa `GET /backoffice/reports/platform/teacher`. Ambos devuelven `TeacherPanelResponse` con filas por estudiante (`studentId`); un estudiante en dos cursos se repite. **No sirven como fuente de un resumen agregado.**
- La página docente resuelve identidades con `UserLookupService` y renderiza detalle individual. Ocultar columnas en la UI no elimina el acceso a esos datos.
- **Ya existe un contrato agregado por curso:** `POST /backoffice/reports/run` (`REPORT_RUN_ENDPOINT`) acepta `courseId: null` (plataforma) y `groupBy: ['COURSE']`. Métricas disponibles en el tipo `ReportMetric`: `ACTIVE_STUDENTS`, `WEEKLY_ACTIVITY`, `APPROVAL_RATE`, `FAILURE_RATE`, `PROMOTION_RATE`, `DROPOUT_RATE`, `LATE_SUBMISSIONS`, entre otras. La respuesta trae filas sin datos de alumnos, `totalElements`, página (máximo 100 por página), `freshness` y `unavailableMetrics`.
- `GET /backoffice/reports/metrics` informa por métrica si está `AVAILABLE`, `AWAITING_CONTRACT` o `NOT_PROVIDED`. La UI debe respetarlo.
- `run` exige `from` y `to` (ISO), con largo mínimo y máximo definido en SYS-05 (`validateReportConfig`). **El período es obligatorio y es un rango de fechas**: no existe catálogo de períodos académicos.
- `GET /backoffice/reports/platform/overview` (`PLATFORM_OVERVIEW_ENDPOINT`) devuelve riesgo y tasa de aprobación agregados con estado `AVAILABLE | NO_DATA | INSUFFICIENT_SAMPLE` (PAR-18). Es el precedente de supresión por muestra mínima. El riesgo se cuenta por inscripción, no por curso.
- Permisos: `viewPlatformOverview` (`backoffice.overview.read`) y `useReportBuilder` (`backoffice.reports.read`/`write`). Los guards del repo exigen el código del backend **y** el rol ADMIN; no se puede asumir permiso solo por rol ni solo por código.
- `AdminCourseCatalogService` contradice un comentario de `permissions.service.ts`: el servicio dice que lista todas las cohortes para un ADMIN, el comentario dice que T02 responde 403 a ADMIN en `/course-cohorts/me` (tpi-course#75, #139). **Sin resolver; no depender del catálogo para listar cursos.**
- `GenericStat` ya se usa en `TeacherPanelRiskSummaryComponent`. Inputs completos de `GenericTable` y demás: leer `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` al implementar.

## Criterio de producto

La administración necesita entender el estado de los cursos y priorizar coordinación; el equipo docente conserva el seguimiento individual. La vista administrativa recibe del servidor solo agregados. No pedir el endpoint docente para luego descartar datos en el cliente.

### Primera entrega

1. KPIs superiores desde `platform/overview` (aprobación global, riesgo agregado) con su estado `AVAILABLE | NO_DATA | INSUFFICIENT_SAMPLE`.
2. Tabla por curso desde `run` agrupado por `COURSE`, solo con métricas `AVAILABLE`, paginada con `totalElements` visible.
3. Filtro de **rango de fechas** (obligatorio, validado con `validateReportConfig`).
4. Fecha de cálculo (`freshness` / `generatedAt`).
5. Ayuda "Alcance y privacidad" con definiciones y límites.

### Fuera de la primera entrega

- "Cursos que ameritan revisión": no hay contrato ni umbrales acordados.
- Filtro "Curso": depende de resolver el catálogo (ver hallazgos).
- "Cantidad de cursos activos": `totalElements` cuenta cursos con datos en el rango, no cursos activos. Rotularlo como "Cursos con datos en el período".

No incluir nombres/IDs de alumnos, emails, legajos, listas de riesgo individual, fichas ni rankings de personas.

## Propuesta de experiencia

- Título: **Resumen académico**. Descripción: **Indicadores globales y agregados de todos los cursos**.
- **Ruta nueva** (propuesta: `reports/academic-summary`), con su propio guard y entrada en el menú de backoffice. **No reemplazar `reports/teacher`**: hoy es la entrada del panel docente de plataforma para quien solo tiene el código organizacional.
- Estados diferenciados: "Sin datos", "Muestra insuficiente" y valor cero. Nunca mostrar 0 cuando el backend manda null.
- Cada fila enlaza al **resumen de cohorte** de `features/courses`, nunca a `reports/teacher/:courseId` (pantalla por estudiante). Ese resumen sirve cohortes de hasta 200 estudiantes (commit `45733c3`): tenerlo en cuenta.
- Señales textuales, no solo color.

## Fase 0 — Verificación de contrato (corta)

No se diseña un endpoint nuevo. Se prueba contra el gateway, con una cuenta ADMIN:

- `POST /reports/run` con `courseId: null`, `groupBy: ['COURSE']` y las métricas de la primera entrega: confirmar que la combinación métrica × `COURSE` responde y cuáles vienen en `unavailableMetrics`.
- Confirmar si `run` aplica supresión de muestra mínima por curso (como PAR-18 en overview). Si no, acordar con backend antes de mostrar cursos pequeños.
- Confirmar qué permisos exactos exige cada llamada para una cuenta con solo reporte global.
- Decidir con producto el rango de fechas por defecto.
- Resultado: lista de métricas confirmadas. Las no confirmadas no se muestran.

## Fase 1 — Modelos y acceso a datos (TDD)

- Tipos propios del resumen; no reutilizar `TeacherPanel`/`TeacherPanelResponse`.
- Servicio con `HttpGenericService.resource()`/`httpResource`, reactivo a rango de fechas y página. Recurso inactivo sin permiso; descartar datos al revocarse el permiso o cambiar de organización.
- Pruebas: URL/cuerpo, respuestas vacías, null, `unavailableMetrics`, errores.
- No llamar `/teacher` ni `/platform/teacher`.

## Fase 2 — Vista y componentes

- Página contenedora nueva en `slices/` del admin y componentes presentacionales aparte; sin mezclar con la tabla de alumnos.
- `GenericStat` para KPIs y `GenericTable` para cursos; `GenericSelect`/`GenericPagination`/`GenericCallout`/`GenericSkeleton`/`GenericEmptyState` solo tras comprobar su API en el `.d.ts`.
- Tokens `--tpi-*` y `--fs-*`; sin colores ni tamaños literales.
- Estados: cargando, error, actualización fallida, sin resultados, datos parciales; textos vía `core/i18n` en `es.json` y `en.json`.

## Fase 3 — Seguridad, accesibilidad y pruebas

- Sin permiso no hay solicitud; permiso revocado u organización cambiada no conserva datos.
- Pruebas de componente: KPIs, tabla, paginación, rango de fechas, vacío/error/carga.
- Teclado, foco, lector de pantalla, no depender solo del color, contraste, zoom 200 %, reflow 320 px (`docs/skills/accessibility/SKILL.md`).
- Vitest; sin Karma ni Zone.js. `npm run check:fast` al iterar, `npm run verify` antes del PR. **No ejecutar `ng build`.**

## Criterios de aceptación

- Lista todos los cursos que el permiso autoriza (`totalElements` visible, paginación sin recortar el universo).
- No solicita, recibe ni renderiza información de alumnos individuales.
- Cada KPI tiene definición, período, denominador y estado sin datos documentados.
- Respeta permisos reactivos y cambio de organización.
- Componentes desde la entrada única de `@2026-p4-fe/ui`; traducciones es/en completas.
- `reports/teacher` sigue funcionando igual para quien lo usa.

## Riesgos / decisiones abiertas

- Métricas sin denominador y ventana acordados pueden inducir decisiones incorrectas.
- Cursos con pocos inscriptos pueden revelar información aun sin identificadores.
- Combinación métrica × `COURSE` no verificada en el frontend (Fase 0).
- Catálogo de cursos con 403 posible para ADMIN (tpi-course#75, #139).
- Los permisos efectivos combinan código y rol ADMIN; si cambia esa política, revisar el guard.

## Archivos de referencia

- `src/app/features/admin/admin.routes.ts` y `admin.routes.spec.ts` — rutas y guards.
- `src/app/core/services/permissions.service.ts` — capacidades y códigos.
- `src/app/features/admin/data-access/reports.models.ts` — `ReportMetric`, `ReportConfig`, `ReportRunResponse`.
- `src/app/features/admin/slices/15-report-builder/data-access/` — `REPORT_RUN_ENDPOINT`, `report-config.validation.ts`.
- `src/app/features/admin/slices/07-admin-dashboard-shell/data-access/platform-overview.models.ts` — overview y `INSUFFICIENT_SAMPLE`.
- `src/app/features/admin/slices/16-teacher-panel/` — panel docente (no tocar).
- `src/app/features/courses/` — resumen de cohorte, destino del enlace de fila.
- `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` — APIs del kit.
- `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`.
