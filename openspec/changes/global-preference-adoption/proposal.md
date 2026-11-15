# Proposal: Global View Mode and Pagination Page Size Preference Adoption

## Why

El Trabajo Práctico Integrador (TPI 2026) cuenta con una arquitectura de interfaz moderna y reactiva basada en componentes Standalone de Angular 22, Change Detection Zoneless con Signals y la biblioteca institucional `@2026-p4-fe/ui`.
Recientemente se implementaron en el core y en `/admin/settings` (dentro del grupo colapsable de **Visualización**) dos preferencias globales institucionales:

1. **Modo de visualización predeterminado** (`readDefaultViewMode` / `readPersistedViewMode` / `persistViewMode`): Tarjetas (`cards`) o Tabla (`list`).
2. **Límite de paginado predeterminado** (`readDefaultPageSize` / `readPersistedPageSize` / `persistPageSize` / `buildPageSizeOptions`): 10, 20, 30, 50, 100 o valor personalizado ("Otro...").

Actualmente, muchas pantallas y tablas de la plataforma inicializan sus modos de visualización con valores cableados (`list` o `cards` fijos) y sus tamaños de página con números mágicos (`10`, `12` o constantes locales desarticuladas) sin consultar las preferencias globales del usuario ni recordar su elección local.
Esta falta de coherencia fragmenta la experiencia del usuario final y de los docentes evaluadores, quienes esperan una interacción unificada en todas las secciones del sistema.

## What

Estandarizar gradualmente y de punta a punta todas las vistas con selector de vista (Tarjetas/Tabla via `generic-view-toggle`) y paginador (`generic-pagination`) en la plataforma, asegurando que:

1. **Prioridad en Cascada**:
   - Nivel 1: Selección explícita recordada localmente por pantalla en `localStorage` (`tpi.<screen>.<viewMode|pageSize>`).
   - Nivel 2: Preferencia global institucional configurada por el usuario en `/admin/settings` (`tpi.view.defaultMode` / `tpi.pagination.defaultPageSize`).
   - Nivel 3: Valor por defecto institucional seguro (`cards` para vista / `10` para paginado).
2. **Opciones Dinámicas de Paginado**:
   - Cada selector de filas por página (`pageSizeOptions`) integra dinámicamente el tamaño configurado mediante `buildPageSizeOptions(BASE_OPTIONS, this.pageSize())`, permitiendo tamaños estándar y personalizados sin romper el control de interfaz.
3. **Persistencia Local Segura**:
   - Cuando el usuario conmuta el modo o cambia las filas por página dentro de una pantalla, la selección se persiste inmediatamente en la clave específica de dicha vista sin alterar la preferencia global de la plataforma.
4. **Cumplimiento Estricto de AGENTS.md**:
   - Uso exclusivo de Signals (`signal`, `computed`, `linkedSignal`), OnPush, inject(), componentes del kit `@2026-p4-fe/ui` (`GenericViewToggle`, `GenericPagination`), WCAG 2.2 AA (accesibilidad de teclado y lectores de pantalla), y cero bypass de linters o tests.

## Scope

La adopción se organiza en 5 fases modulares:

- **Fase 1: Módulo Admin y Backoffice (`features/admin`)**: Ingestion Monitor, Proveedores LLM, Modelos LLM, Parámetros, Alertas, Consumo IA, Resumen Académico, Users List y Whitelist.
- **Fase 2: Módulo Cursos y Calibración (`features/courses`, `features/course-calibration`)**: Course List, Cohort Attempts, Subjects, Grades Toolbar, Course AI Models, Credit History y Calibration Hub.
- **Fase 3: Módulo Desafíos (`features/challenges`)**: Challenge Library, Challenge List, Marketplace, My Attempts, Compose Quiz, Question Generator, Theory Bank e Integrity Review.
- **Fase 4: Módulo Marketplace y Economía (`features/marketplace`, `features/accounting`)**: Catalogs, Auctions, Chests, Course Goals, Staff Economy, Inventory y Wallet Movements.
- **Fase 5: Módulos Transversales y de Usuario (`features/profile`, `features/ranking`, `features/notifications`, `features/organization`)**: Access History, Git Credentials, Rankings, Notifications y Help Manuals.

## Delivery Strategy

- `single-pr` con declaración de excepción de tamaño (`size:exception`), estructurando internamente el trabajo en commits atómicos por unidad de trabajo convencional (`feat(admin): ...`, `feat(courses): ...`, etc.).
