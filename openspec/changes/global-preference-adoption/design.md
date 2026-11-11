# Technical Design: Global View Mode and Pagination Page Size Preference Adoption

## Architectural Context

El frontend del TPI 2026 sigue una arquitectura limpia basada en Slices Verticales (`src/app/features/{domain}`) con el patrón **Container / Presentational**:

- **Smart Components (`pages/`)**: Inyectan servicios vía `inject()`, gestionan signals (`signal`, `computed`, `linkedSignal`), se suscriben reactivamente a `httpResource` y orquestan la presentación.
- **Presentational Components (`ui/`)**: Reciben inputs (`input()`, `input.required()`), emiten eventos (`output()`) y operan con `ChangeDetectionStrategy.OnPush`.
- **Core Utilities (`core/utils/`)**: Encapsulan la lógica transversal de persistencia sin acoplamiento a frameworks externos o componentes particulares.

```mermaid
flowchart TD
    subgraph Core ["Core Utilities & Pagination"]
        PV[persisted-view-mode.util.ts]
        PP[pagination.ts - readPersistedPageSize / persistedPageSize]
    end

    subgraph Settings ["Admin Settings"]
        SS[SystemSettingsPageComponent]
        SF[SystemSettingsFormComponent]
        VMS[ViewModeSettingsService]
        PSS[PageSizeSettingsService]
    end

    subgraph Views ["Platform Feature Slices"]
        V1["features/admin/*"]
        V2["features/courses/*"]
        V3["features/challenges/*"]
        V4["features/marketplace/*"]
        V5["features/accounting/*"]
        V6["features/profile & ranking/*"]
    end

    Settings -->|Persists Global Defaults| PV
    Settings -->|Persists Global Defaults| PP
    Views -->|Cascading Read & Local Store| PV
    Views -->|Cascading Read & Local Store| PP
```

---

## Technical Approach & Standards

### 1. View Mode Pattern

Para cada pantalla con conmutación de vista:

```typescript
import { ViewMode } from '@2026-p4-fe/ui';
import { persistViewMode, readPersistedViewMode } from '../../../../core/utils/persisted-view-mode.util';

export const SCREEN_VIEW_KEY = 'tpi.<module>.<screen>.viewMode';

// Inside Component:
readonly view = signal<ViewMode>(readPersistedViewMode(SCREEN_VIEW_KEY, 'cards'));

protected setView(mode: ViewMode): void {
  this.view.set(mode);
  persistViewMode(SCREEN_VIEW_KEY, mode);
}
```

En la plantilla:

```html
<generic-view-toggle
  [value]="view()"
  (valueChange)="setView($event)"
  aria-label="{{ 'common.viewToggle.label' | t }}"
/>
```

---

### 2. Page Size Pattern

Tras el merge de #2565 no hay un helper propio: cada pantalla usa los perfiles de
`core/pagination` (`PAGE_SIZE.list | dense | cards`) y `persistedPageSize()` /
`persistedViewPageSize()`. Este cambio solo agrega el default global como paso intermedio de
`readPersistedPageSize()`:

1. Tamaño recordado para la pantalla (`tpi.pageSize.<key>`).
2. Default global de `/admin/settings` (`tpi.pagination.defaultPageSize`), **solo para el perfil
   `list`**. `dense` (20/50/100) y `cards` (12/24/48) conservan su default porque sus opciones del
   paginador no incluirían el valor configurado (p. ej. 10 o 30).
3. `fallback` del perfil.

```typescript
import { PAGE_SIZE, persistedPageSize } from '../../../../core/pagination';

// Inside Component: lee 1 → 2 → 3 y persiste cada .set() válido (1..MAX_PAGE_SIZE).
readonly pageSize = persistedPageSize(PAGE_SIZE.list, 'admin.<slice>');
```

Las tres pantallas de auditoría (`admin.audit`, `admin.audit.users`, `admin.audit.coinGrants`)
pasan de `signal()` a `persistedPageSize(PAGE_SIZE.dense, key)`: recuerdan el tamaño elegido, pero
no toman el default global por ser `dense`.

---

## Phased Execution Strategy

> **Superado por #2565.** La adopción por pantalla la hizo #2565 con `persistedPageSize()`; las
> fases siguientes quedan como registro del plan original. Este cambio cubre solo el default
> global (perfil `list`) y la migración de las pantallas de auditoría.

### Phase 1: Módulo Admin / Backoffice (`features/admin`)

- Slices: `06-ingestion-monitor`, `09-llm-providers`, `10-llm-models`, `14-alerts`, `17-ai-consumption`, `22-academic-summary`, `users-list-page`, `whitelist-admin-page`.
- Unificar constantes de `localStorage` con prefijo canónico `tpi.admin.<slice>.<viewMode|pageSize>`.

### Phase 2: Módulo Cursos y Calibración (`features/courses`, `features/course-calibration`)

- Vistas: `course-list-page`, `cohort-attempts-page`, `subjects-page`, `cohort-grades-toolbar`, `course-ai-models`, `course-credit-history`, `calibration-hub-page`.
- Claves: `tpi.courses.<screen>.<viewMode|pageSize>`.

### Phase 3: Módulo Desafíos (`features/challenges`)

- Vistas: `challenge-library-page`, `challenge-list-page`, `challenge-marketplace-page`, `my-attempts-page`, `compose-quiz-page`, `question-generator-page`, `theory-bank-page`, `integrity-review-page`.
- Claves: `tpi.challenges.<screen>.<viewMode|pageSize>`.

### Phase 4: Módulo Marketplace y Economía (`features/marketplace`, `features/accounting`)

- Vistas: `catalog-page`, `catalog-manage-list-page`, `auctions-manage-page`, `chests-manage-page`, `course-goals-manage-page`, `staff-economy-page`, `economy-inventory`, `wallet-movements`.
- Claves: `tpi.marketplace.<screen>.<viewMode|pageSize>` y `tpi.accounting.<screen>.<viewMode|pageSize>`.

### Phase 5: Módulos Transversales y de Perfil (`features/profile`, `features/ranking`, `features/notifications`, `features/organization`)

- Vistas: `access-history-panel`, `git-credentials-page`, `ranking-page`, `ranking-course-picker`, `notifications-page`, `help-manuals-page`.
- Claves: `tpi.profile.<screen>.<viewMode|pageSize>`, etc.

---

## Quality Gate Checklist per Phase

1. **Tests unitarios al 100%**:
   - Cada spec limpia `localStorage` en `beforeEach`/`afterEach`.
   - Tests específicos que comprueban la adopción del default global y la persistencia local.
2. **Harness Checks**:
   - `npm run check:fast` limpio tras cada modificación.
   - `npm run verify` ejecutado con éxito antes del commit de cada fase.
3. **Commit Semántico**:
   - Mensaje convencional en inglés sin `Co-Authored-By` ni atribución de IA.
