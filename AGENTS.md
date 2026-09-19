# AGENTS.md — AI Agents & Developer Guidelines (TPI 2026)

Este documento define las reglas de diseño, arquitectura, codificación y estilo para el repositorio frontend del **Trabajo Práctico Integrador (TPI 2026)** de la cátedra de Programación IV (UTN FRC).
Cualquier agente de IA (Claude, Gemini, Cursor, Copilot) o desarrollador debe cumplir estrictamente estas directivas.

---

## 🚫 FORBIDDEN (Falta Grave / Rechazo Inmediato de PR)

1. **PROHIBIDO Hardcodear Endpoints o URLs de APIs**:
   - Nunca escribas `http://localhost:3000`, `http://localhost:8080`, IPs o dominios absolutos en servicios o componentes.
   - **Obligatorio**: Todo servicio HTTP debe utilizar `environment.apiUrl` (`/api`).
   - El enrutamiento hacia el backend es responsabilidad exclusiva de `proxy.conf.json` en desarrollo y de Nginx en producción.
2. **PROHIBIDO Usar `NgModule` o decoradores `@NgModule`**:
   - Todo componente, directiva o pipe es **Standalone por defecto** (no agregar `standalone: true` en Angular 22+).
   - No usar `declarations` bajo ninguna circunstancia.
3. **PROHIBIDO Usar Sintaxis de Templates Legacy**:
   - No uses `*ngIf`, `*ngFor` ni `*ngSwitch`.
   - **Obligatorio**: Usar los bloques de control nativos: `@if`, `@for (item of items(); track item.id)`, `@switch` y `@defer`.
4. **PROHIBIDO Usar Decoradores Legacy en Clases**:
   - No usar `@Input()`, `@Output()` ni `@Input()/@Output()` en tándem. Usar `input()`, `input.required()`, `output()` y `model()`.
   - No usar `@ViewChild()`, `@ContentChild()`, `@ViewChildren()`. Usar `viewChild()`, `contentChild()`, `viewChildren()`.
5. **PROHIBIDO Inyectar Dependencias por Constructor**:
   - No uses constructores `constructor(private myService: MyService)`.
   - **Obligatorio**: Usar la función `inject()`: `private readonly myService = inject(MyService);`.
6. **PROHIBIDO Usar `BehaviorSubject` para Estado Local de UI**:
   - La reactividad de componentes se resuelve exclusivamente con **Signals**: `signal()`, `computed()`, `linkedSignal()`.
7. **PROHIBIDO `zone.js`, Karma o Jasmine**:
   - El proyecto es **Zoneless** (`provideZonelessChangeDetection()`). No agregues `zone.js` a polyfills.
   - Las pruebas unitarias se ejecutan con **Vitest**.
8. **PROHIBIDO `console.log` en Código Productivo**:
   - Usar el `LoggerService` centralizado (`src/app/core/logger/logger.service.ts`), el cual sanitiza secretos y ajusta niveles según el entorno.
9. **PROHIBIDO `localStorage` para Tokens de Autenticación o Roles**:
   - La sesión se gestiona con cookies seguras de servidor (`__Host-tpi-session`, `HttpOnly`, `SameSite=Strict`, `Secure`) o tokens inyectados por el API Gateway / servicio de Auth.
10. **Desarrollo Desacoplado con `proxy.conf.json`**:
   - No hay BFF intermedio. Para desarrollo local, cada equipo configura el puerto de su microservicio en `proxy.conf.json` para pegarle directo sin levantar el Gateway (ver `PROXY.md`).

---

## ✅ REQUIRED STANDARDS (Estándares Obligatorios)

### 1. Idioma del Código y Documentación
- **Todo el código, nombres de archivos, interfaces, tipos, clases, métodos y variables deben estar redactados en INGLÉS**.
- **Toda la documentación JSDoc debe estar escrita en INGLÉS**.
- Los textos de cara al usuario final en la interfaz gráfica (UI) deben estar en **Español** según los requisitos del PRD.

### 2. Arquitectura Vertical Slice (Feature-First)
Cada dominio funcional en `src/app/features/{domain}/` se estructura bajo el patrón **Container / Presentational**:
- **`pages/` (Smart / Container Components)**:
  - Inyectan stores o servicios (`inject()`), coordinan la lógica, escuchan outputs y pasan signals a componentes hijos.
  - Tienen su propia ruta asignada en `*.routes.ts`.
- **`ui/` (Dumb / Presentational Components)**:
  - Componentes puros sin inyección de servicios de negocio.
  - Reciben datos vía `input()` o `input.required()`.
  - Emiten eventos hacia arriba mediante `output()`.
  - Configurados con `changeDetection: ChangeDetectionStrategy.OnPush`.
- **`data-access/`**:
  - Centraliza el estado del dominio (`*.store.ts` con NgRx SignalStore), servicios HTTP (`*.service.ts`) y modelos/interfaces (`*.models.ts`).

### 3. Orden de Imports
Mantén un orden estricto de importación con separaciones de línea entre grupos:
1. Angular core y paquetes oficiales (`@angular/core`, `@angular/router`, etc.)
2. Librerías externas (`rxjs`, `@ngrx/signals`, etc.)
3. Librería compartida institucional (`@tpi/ui`, `@tpi/ui/theme`, etc.)
4. Core de la aplicación (`src/app/core/...`)
5. Data access del feature o imports relativos

### 4. Buenas Prácticas TypeScript
- **Modo Estricto**: `strict: true`. No uses `any`. Si el tipo es dinámico, tipa con `unknown` y usa Type Guards.
- Usa optional chaining (`?.`) y nullish coalescing (`??`) para valores nulos o indefinidos.
- Nombres significativos y descriptivos: `isUserLoggedIn`, `hasExceededRetries`, `fetchChallengeDetails()`.
- Convención de nombres de archivo: **kebab-case** consistente (`challenge-list-page.component.ts`, `courses.service.ts`).

---

## 🧪 Testing Guidelines (Vitest)

- Ubica cada archivo de test junto a su implementación (`*.spec.ts`).
- Para servicios puros, funciones utilitarias y SignalStores, evita usar `TestBed` si no es estrictamente necesario: testéalos como clases/funciones TypeScript puras para mayor velocidad.
- Para componentes, usa `ComponentFixture` de `@angular/core/testing` seteando inputs con `fixture.componentRef.setInput(...)`.
- Mantén `npm test` siempre en verde antes de abrir o actualizar un Pull Request.

---

## 🌿 Git & Pull Request Guidelines

### Estilo de Commits (Conventional Commits)
Sigue el formato estandarizado en inglés:
```text
feat(ranking): add P90 promotion and P10 regular risk badges
fix(auth): prevent infinite redirect loop on expired session
refactor(challenges): migrate challenge service to signal inputs
test(bank): add unit tests for coin transaction ledger
docs(readme): update local setup instructions for Docker proxy
```

### Proceso de Pull Requests
1. Abre el PR como **Draft**.
2. Verifica que el nombre de tu rama cumpla la convención validada por CI:
   - Hacia `develop`: `feature/<nombre>` o `fix/<nombre>`.
   - Hacia `main`: `release/<version>` o `hotfix/<nombre>`.
3. Completa **todos** los puntos del checklist en [.github/pull_request_template.md](./.github/pull_request_template.md).
4. Agrega capturas de pantalla o GIFs si el cambio involucra modificaciones visuales en la interfaz.
5. Pasa el PR a **Ready for review** únicamente cuando los checks de CI (lint, build, tests, no source maps en dist) estén aprobados.
