# Spec: Global View Mode and Pagination Page Size Preference Adoption

## Requirements

### Requirement 1: Cascading View Mode Resolution

Cada componente de página o contenedor que implemente visualización dual (Tarjetas y Tabla mediante `<generic-view-toggle>`) DEBE inicializar su señal de modo de visualización utilizando `readPersistedViewMode(SCREEN_STORAGE_KEY, FALLBACK)`.

#### Scenario 1.1: Primera visita sin preferencia específica ni global

- **Given** que `localStorage` no tiene registrada la clave de pantalla `SCREEN_STORAGE_KEY`
- **And** no existe preferencia global en `tpi.view.defaultMode`
- **When** se monta el componente
- **Then** el modo activo es el `fallback` indicado (o `'cards'` por defecto institucional)

#### Scenario 1.2: Adopción de la preferencia global

- **Given** que el usuario configuró `'list'` como preferencia global en `/admin/settings`
- **And** no existe una preferencia específica previa en `SCREEN_STORAGE_KEY`
- **When** se abre la pantalla por primera vez
- **Then** el modo activo se inicializa automáticamente en `'list'`

#### Scenario 1.3: Prevalencia de la preferencia específica de pantalla

- **Given** que el usuario configuró `'list'` como preferencia global
- **And** el usuario seleccionó previamente `'cards'` en esta pantalla específica guardado en `SCREEN_STORAGE_KEY`
- **When** se monta el componente
- **Then** el modo activo es `'cards'`, respetando la decisión puntual del usuario para esa vista

#### Scenario 1.4: Conmutación y persistencia local

- **Given** una pantalla con modo dual visible
- **When** el usuario hace click en el botón de conmutación de vista
- **Then** la señal `view` se actualiza inmediatamente
- **And** se persiste el nuevo modo en `SCREEN_STORAGE_KEY` sin sobreescribir la preferencia global `tpi.view.defaultMode`

---

### Requirement 2: Cascading Page Size Resolution & Dynamic Option Generation

Cada componente de página o contenedor que pagine datos mediante `<generic-pagination>` DEBE inicializar su señal de límite de página con `readPersistedPageSize(SCREEN_STORAGE_KEY, FALLBACK)` y proveer `pageSizeOptions` calculadas dinámicamente con `buildPageSizeOptions(BASE_OPTIONS, this.pageSize())`.

#### Scenario 2.1: Inicialización con estándar global

- **Given** que el usuario configuró `25` como tamaño de página global en `/admin/settings`
- **And** no hay tamaño específico en `SCREEN_STORAGE_KEY`
- **When** la tabla se monta
- **Then** la señal `pageSize` se inicializa con `25`
- **And** el array `pageSizeOptions` incluye `25` ordenado ascendentemente

#### Scenario 2.2: Soporte de tamaños personalizados ("Otro...")

- **Given** que el usuario configuró un tamaño custom `104` en `/admin/settings`
- **When** la vista consulta `pageSizeOptions`
- **Then** `pageSizeOptions` contiene `[..., 104]`
- **And** el `<generic-pagination>` renderiza la opción `104` como valor seleccionable y activo

#### Scenario 2.3: Cambio de tamaño de página y reseteo de offset

- **Given** una lista en la página 3 con `pageSize = 10`
- **When** el usuario selecciona `50` en el selector de filas por página
- **Then** `pageSize` se actualiza a `50`
- **And** el offset o índice de página se resetea a la primera página (`0`)
- **And** se guarda `50` en `SCREEN_STORAGE_KEY` en `localStorage`

---

### Requirement 3: Accessibility & Design Tokens (AGENTS.md)

Todos los componentes actualizados DEBEN cumplir estrictamente con las reglas de accesibilidad WCAG 2.2 AA y no utilizar elementos de formulario nativos sin encapsulación o directivas autorizadas del kit `@2026-p4-fe/ui`.

#### Scenario 3.1: Accesibilidad del View Toggle

- **Given** un `<generic-view-toggle>` en la barra de herramientas de la vista
- **Then** posee `aria-label` o `aria-labelledby` traducido descriptivo (ej. "Modo de visualización")
- **And** permite navegación fluida mediante teclado (Tab, Arrow keys, Enter/Space)

#### Scenario 3.2: Accesibilidad de la Paginación

- **Given** un `<generic-pagination>` con selector de tamaño
- **Then** el selector de página cuenta con etiqueta accesible traducida
- **And** el cambio de página o tamaño anuncia la actualización en regiones `aria-live`
