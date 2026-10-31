# PR #1903 — Habilitación de "Abrir ahora" para Borradores de Subastas (F1-001, F1-002)

- **Pull Request:** [#1903](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/1903)
- **Rama:** `feature/f1-001-auction-open-now` (base: `origin/develop`)
- **Hallazgos de Auditoría:** `F1-001`, `F1-002` (`AUDITORIA-develop-2026-10-28 - Front sin backend`)
- **Backend de Soporte:** `2026-P4-BE/tpi-market#334`

---

## 1. Contexto y Motivación

En la auditoría del 28/10/2026 (`AUDITORIA-develop-2026-10-28`), se detectaron los hallazgos **F1-001** y **F1-002**: el frontend contaba con la lógica y llamadas preparadas para el endpoint `POST /api/market/courses/{courseId}/auctions/{auctionId}/open`, pero el microservicio `tpi-market` aún no exponía dicha ruta (únicamente soportaba programación y cancelación del ciclo de vida). Por tal motivo, la funcionalidad se encontraba deshabilitada detrás de la bandera booleana `AUCTION_OPEN_NOW_AVAILABLE = false` con comentarios de deuda técnica `TODO(backend)`.

Con la publicación y merge de `2026-P4-BE/tpi-market#334`, el backend implementó formalmente el contrato esperado:

- **Ruta:** `POST /api/market/courses/{courseId}/auctions/{auctionId}/open`
- **Cuerpo (Request Body):** `{ "version": number }` (con control de concurrencia optimista; rechaza campos desconocidos).
- **Respuesta (Response DTO):** `AuctionResponseDto` (subasta con estado `OPEN` y versión incrementada).
- **Manejo de Errores (Problem Details RFC 7807):**
  - `400 Bad Request`: Borrador incompleto o fecha de finalización posterior al límite de la cohorte.
  - `409 Conflict`: Versión desactualizada (_stale version_) o la subasta no está en estado `DRAFT`.
  - `404 Not Found`: Curso o subasta inexistente.

El objetivo de la PR #1903 fue activar de forma segura la bandera de apertura inmediata, remover los comentarios obsoletos de backend y actualizar la suite de pruebas unitarias.

---

## 2. Alcance (Scope)

### IN

- **Activación del Feature Flag:** Cambiar `AUCTION_OPEN_NOW_AVAILABLE` a `true` en `auction-manage-view.ts`.
- **Limpieza de Documentación de Código:** Eliminar comentarios `TODO(backend)` en modelos (`auction-manage.models.ts`), servicio (`auction-manage.service.ts`), vistas y componentes de formulario.
- **Exposición en UI:**
  - Botón **"Abrir ahora"** en tarjetas (`cards`) y filas (`list`) de subastas en estado borrador (`DRAFT`) dentro de la pantalla de gestión (`/marketplace/auctions/manage`), antecediendo al botón "Programar".
  - Modal de confirmación (`GenericConfirmModal`) para evitar aperturas accidentales.
  - Opción de lanzamiento **"Abrir ahora"** en el selector de paso del formulario de subastas (`AuctionFormComponent`).
  - Orquestación en `AuctionFormPageComponent` para guardar cambios (`PATCH`) y abrir inmediatamente (`POST /open`) con la nueva versión incrementada.
- **Cobertura de Pruebas Automatizadas:**
  - Pruebas unitarias de resolución de vistas y acciones (`auction-manage-view.spec.ts`).
  - Pruebas unitarias de componentes de acción (`auction-actions.component.spec.ts`).
  - Pruebas unitarias del formulario y página de formulario (`auction-form.component.spec.ts`, `auction-form-page.component.spec.ts`).
  - Pruebas de integración de componentes de página con llamadas HTTP mockeadas (`auctions-manage-page.component.spec.ts`).

### OUT

- Alteraciones en contratos del backend o endpoints existentes de `tpi-market`.
- Modificaciones en subastas que ya se encuentran en estado `SCHEDULED`, `OPEN` o `CLOSED`.
- Cambios en el diseño de componentes base de `@2026-p4-fe/ui`.

---

## 3. Resumen de Cambios Técnicos

### 3.1. Bandera de Disponibilidad (`auction-manage-view.ts`)

Se actualizó la constante exportada:

```typescript
/**
 * Whether the screens offer to open a draft right away (`POST /auctions/{id}/open`). Turning it
 * off hides every "Open now" entry point at once, without touching the screens.
 */
export const AUCTION_OPEN_NOW_AVAILABLE = true;
```

Al ser `true`:

- `toAuctionCardView()` calcula `canOpenNow: auction.status === 'DRAFT' && AUCTION_OPEN_NOW_AVAILABLE`.
- `auctionActionsFor()` devuelve para `DRAFT`:
  ```typescript
  { buttons: ['openNow', 'schedule'], menu: ['edit', 'discard'] }
  ```
  otorgando prioridad visual a "Abrir ahora" como acción primaria.

### 3.2. Modelos y Capa de Servicio

- **`AuctionOpenRequest` (`auction-manage.models.ts`):** Documentado limpiamente como el payload del comando con bloqueo de versión concurrente:
  ```typescript
  export interface AuctionOpenRequest {
    readonly version: number;
  }
  ```
- **`AuctionManageService.openNow()` (`auction-manage.service.ts`):** Realiza la llamada HTTP:
  ```typescript
  POST /api/market/courses/${courseId}/auctions/${auctionId}/open
  Body: { version }
  ```

### 3.3. Flujo en Pantalla de Gestión (`AuctionsManagePageComponent`)

- Al hacer clic en "Abrir ahora", se despliega un diálogo de confirmación `GenericConfirmModal` (`openNowOpen = signal(true)`).
- Al confirmar (`confirmOpenNow()`), se invoca `auctionManageService.openNow(...)`.
- Ante una respuesta exitosa, se recarga la grilla/lista de subastas y se muestra el toast informativo: _"Subasta abierta. Los alumnos ya pueden ofertar."_.

### 3.4. Flujo en Pantalla de Formulario (`AuctionFormPageComponent`)

- Si un profesor edita un borrador y selecciona la opción de lanzamiento "Abrir ahora" (`launch: 'OPEN'`), el componente encadena dos operaciones reactivas:
  1. `PATCH /api/market/courses/{courseId}/auctions/{auctionId}`: Guarda los cambios del formulario en el borrador y recibe la versión actualizada `version: N+1`.
  2. `POST /api/market/courses/{courseId}/auctions/{auctionId}/open`: Envía `{ version: N+1 }` para abrir la subasta de inmediato.
- Si se crea una subasta nueva desde cero con "Abrir ahora", se publica directamente en estado abierto mediante el endpoint de creación configurado.

---

## 4. Archivos Modificados

| Archivo                                                                                          | Tipo de Cambio         | Descripción                                                                                                           |
| ------------------------------------------------------------------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `src/app/features/marketplace/data-access/auction-manage-view.ts`                                | Configuración / Lógica | Activación de `AUCTION_OPEN_NOW_AVAILABLE = true` y limpieza de comentarios.                                          |
| `src/app/features/marketplace/data-access/auction-manage.models.ts`                              | Modelos                | Eliminación de `TODO(backend)` en interfaz `AuctionOpenRequest`.                                                      |
| `src/app/features/marketplace/data-access/auction-manage.service.ts`                             | Servicio HTTP          | Eliminación de `TODO(backend)` en método `openNow()`.                                                                 |
| `src/app/features/marketplace/ui/auction-form/auction-form.component.ts`                         | Presentacional         | Actualización de comentarios en la opción condicional `launch: 'OPEN'`.                                               |
| `src/app/features/marketplace/data-access/auction-manage-view.spec.ts`                           | Pruebas Unitarias      | Validación de `AUCTION_OPEN_NOW_AVAILABLE === true`, acciones disponibles en borrador y fallback si el flag se apaga. |
| `src/app/features/marketplace/ui/auction-actions/auction-actions.component.spec.ts`              | Pruebas Unitarias      | Validación de que "Abrir ahora" figura primero en borradores y "Programar" queda secundario.                          |
| `src/app/features/marketplace/ui/auction-form/auction-form.component.spec.ts`                    | Pruebas Unitarias      | Validación de presencia de la opción "Abrir ahora" en el selector de paso.                                            |
| `src/app/features/marketplace/pages/auction-form-page/auction-form-page.component.spec.ts`       | Pruebas Unitarias      | Test del encadenamiento de guardado `PATCH` seguido de `POST /open` con la nueva versión incrementada.                |
| `src/app/features/marketplace/pages/auctions-manage-page/auctions-manage-page.component.spec.ts` | Pruebas Unitarias      | Validación de botones en vistas cards y list, y apertura mediante modal confirmando versión.                          |

---

## 5. Verificación y Calidad

- **Pruebas Unitarias (Vitest):**
  - Todas las suites de marketplace pasan al 100% (2455/2455 tests exitosos).
  - Se añadieron tests específicos para verificar la concurrencia optimista (versión incrementada) y la confirmación modal previa al POST.
- **Diseño y Accesibilidad:**
  - Uso estricto de componentes institucionales `@2026-p4-fe/ui` (`GenericConfirmModal`, `GenericButton`).
  - Tokens de diseño CSS validados (sin colores hex/rgb ni tamaños de fuente literales).
  - Textos internacionalizados mediante claves i18n (`src/assets/i18n/es.json` y `en.json`).
- **Control de Regresión:**
  - Si fuera necesario deshabilitar la funcionalidad ante una eventual indisponibilidad de backend, basta con alternar `AUCTION_OPEN_NOW_AVAILABLE = false`, ocultando todos los puntos de entrada en un único punto sin impacto en el resto de la interfaz.
