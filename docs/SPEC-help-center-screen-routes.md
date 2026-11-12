# SDD Frontend — Consumo de rutas de pantalla del Centro de ayuda

> **Estado:** IMPLEMENTADO en `feature/help-center-manual-sections` → PR contra `develop`.  
> **Rama:** `feature/help-center-manual-sections`  
> **Servicio consumido:** `llm-service` (Tema 07), endpoints `/api/llm/v1/help/**`  
> **Stack:** Angular 22, TypeScript estático, Signals, Control Flow nativo (`@if`, `@for`), componentes Standalone, `OnPush`.  
> **Base:** Conversación con el equipo backend sobre `feature/rag-centro-ayuda`.

---

## 1. Problema

El Centro de ayuda (`/help`) debe mostrar en cada guía un botón **«Abrir la pantalla»** que lleve al usuario a la ruta de la aplicación que describe la guía (p. ej. `/admin/alerts`).

Hasta ahora el frontend resolvía esa ruta con un mapa local estático (`help-screen-routes.ts`) indexado por número de guía, que no reaccionaba cuando el manual cambiaba.

El backend ahora devuelve la ruta automáticamente extraída del PDF del manual, en el campo `route` (`string | null`) del detalle de cada guía (`GET /help/features/{number}`). El frontend debe consumir ese campo y validarlo antes de mostrar el botón.

---

## 2. Decisión de diseño

| Punto                            | Decisión                                                                                        | Motivo                                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dónde se resuelve la ruta**    | En el contenedor (`HelpCenterPageComponent`), no en el presentational (`HelpArticleComponent`). | Respeta el patrón Container/Presentational de `AGENTS.md`: el page inyecta y coordina; el artículo solo recibe inputs y emite nada.                                                                                        |
| **Primera opción**               | `detail.route` del backend (`HelpFeatureDetail.route`).                                         | Es la fuente de verdad cuando el backend la tiene cargada.                                                                                                                                                                 |
| **Fallback**                     | `helpScreenRoute(audience, number)` del mapa local (`help-screen-routes.ts`).                   | Se usa solo cuando `detail.route` es `null` o no pasa validación.                                                                                                                                                          |
| **Validación**                   | `resolveHelpScreenPath(route)` sin inyección de `Router`.                                       | Las pantallas son hijos lazy-loaded bajo `o/:slug`; `router.config` no las ve hasta que cargan. Una regex estricta (`^/[A-Za-z0-9._~/-]*$`, sin `//`, sin `..`, máx. 200 chars) es suficiente y no rompe con lazy loading. |
| **Renderizado del botón**        | Solo si hay ruta resuelta (backend o fallback). Si no hay ninguna, no se renderiza.             | Nunca se navega a una ruta inexistente ni se muestra un botón roto.                                                                                                                                                        |
| **Pantalla de gestión de rutas** | No está en alcance.                                                                             | `PUT /help/routes/{audience}` y `DELETE /help/routes/{audience}/{featureNumber}` pertenecen a la consola de manuales (PR #2359, backend). El frontend de ese ABM va en un PR posterior.                                    |

---

## 3. Alcance

### ✅ Dentro de alcance

- Consumir `detail.route` en `HelpCenterPageComponent` y pasarlo a `HelpArticleComponent` como input `screenPath`.
- Validar la ruta con `resolveHelpScreenPath()` antes de armar el `routerLink`.
- Mantener `help-screen-routes.ts` como mapa de fallback mientras el backend no devuelva `route`.
- Actualizar specs de prueba para el nuevo flujo (ya existen y pasan).

### ❌ Fuera de alcance

- Pantalla de edición de rutas en la consola de manuales (mecanismo de excepción del backend).
- Cambios en el parser del PDF ni en el backend.
- Rutas por organización (los manuales son de alcance `PLATFORM`).
- Inyección de `Router` en `resolveHelpScreenPath` o en `HelpArticleComponent`.

---

## 4. Modelo de datos (TypeScript)

`src/app/features/help/data-access/help-manual.models.ts`:

```ts
export interface HelpFeatureDetail extends HelpFeatureSummary {
  readonly group: { readonly number: number; readonly title: string };
  readonly manual: HelpManualInfo;
  readonly location: readonly string[];
  /**
   * App path of the screen the guide describes, relative to the organization ("/admin/alerts"),
   * set by the platform. Null when none is loaded; never trusted before `resolveHelpScreenPath`.
   *
   * JSON del backend: el campo **siempre** está presente (aunque sea `null`), gracias a
   * `JsonInclude.ALWAYS`. Nunca viene `undefined`.
   *
   * TypeScript: el campo es `readonly route?: string | null` (`?` opcional) para no romper
   * el contrato con el tipado estricto, pero en tiempo de ejecución siempre existirá.
   *
   * Uso seguro en el frontend:
   *   • `detail.route.length`              → OK: el backend garantiza que viene definido.
   *   • `detail.route!.length`             → También OK (non-null assertion).
   *   • `detail.route ?? '/some-fallback'` → Patrón recomendado si se quiere ser
     extra cuidadoso a pesar de la garantía del backend.
   */
  readonly route?: string | null;
  readonly blocks: readonly HelpFeatureBlock[];
  readonly references: readonly { readonly number: string; readonly title: string }[];
}
```

---

## 5. Data-access

### 5.1 `resolveHelpScreenPath(route: string | null): string | null`

Archivo: `src/app/features/help/data-access/resolve-help-screen-path.ts`

Comportamiento:

- Recibe una ruta devuelta por el backend (ej. `/admin/alerts`).
- Devuelve `null` si la ruta está vacía, supera los 200 caracteres, tiene esquema/host (`http://`, `//`), contiene `..` o espacios, o no cumple el patrón de path de app.
- Devuelve la ruta misma si pasa todas las validaciones.

```ts
/** Longest path the backend stores (`help_feature_routes.route`). */
const MAX_ROUTE_LENGTH = 200;

/** What the backend accepts too: a path of the app, never a URL. */
const APP_PATH = /^\/[A-Za-z0-9._~/-]*$/;

/**
 * The route of a guide's screen, or null when it cannot be trusted. The backend stores it, but a
 * path that came over the network becomes a `routerLink`, so it is checked here too: it must be a
 * plain path of the app (no scheme, no host, no `..`, no `//`).
 *
 * The router config is not walked: the app's screens are lazy children under `o/:slug`, which a
 * config walk cannot see until they load.
 */
export function resolveHelpScreenPath(route: string | null | undefined): string | null {
  if (!route || route.length > MAX_ROUTE_LENGTH || !APP_PATH.test(route)) return null;
  if (route.includes('//') || route.split('/').includes('..')) return null;
  return route;
}
```

Es una función pura, sin inyección de `Router`, con su propio spec (`resolve-help-screen-path.spec.ts`).

### 5.2 `helpScreenRoute(audience, featureNumber): string | null`

Archivo: `src/app/features/help/data-access/help-screen-routes.ts`

Mapa local de fallback, indexado por audiencia y número de guía. Se usa solo cuando `detail.route` es `null` o inválido.

```ts
export function helpScreenRoute(audience: HelpAudience, number: string): string | null {
  return HELP_SCREEN_ROUTES[audience]?.[number] ?? null;
}
```

---

## 6. Componentes

### 6.1 `HelpCenterPageComponent` (contenedor)

Archivo: `src/app/features/help/pages/help-center-page/help-center-page.component.ts`

Resuelve la ruta del artículo abierto y la pasa al presentational:

```ts
/** Route of the screen the open manual guide describes, inside the organization of the URL. */
readonly manualScreenPath = computed(() => {
  const detail = this.manualDetail.value();
  // The backend's route first; the local table only while it does not send one.
  const route = detail
    ? (resolveHelpScreenPath(detail.route) ??
      helpScreenRoute(detail.manual.audience, detail.number))
    : null;
  return route ? this.screenPath(route) : null;
};
```

`screenPath(route)` aplica `scopeOrganizationPath` para incluir el prefijo de organización de la URL actual.

### 6.2 `HelpArticleComponent` (presentational)

Archivo: `src/app/features/help/ui/help-article/help-article.component.ts`

Recibe todo por inputs, sin inyectar servicios:

```ts
readonly guide = input.required<HelpFeatureDetail>();
/** Route of the screen the guide describes, already scoped to the organization; null hides the button. */
readonly screenPath = input<string | null>(null);
```

Template (`help-article.component.html`):

```html
@if (screenPath(); as path) {
<a genericButton variant="secondary" size="sm" [routerLink]="path">
  {{ 'helpCenter.manual.openScreen' | t }}
</a>
}
```

Reglas:

- Standalone, `OnPush`, `templateUrl`/`styleUrl` separados.
- Sin constructor DI, sin `inject(Router)`, sin `inject(HelpFeatureService)`.
- El botón (`<a genericButton>`) solo se renderiza si hay `screenPath`.
- Nunca se nestar un `<generic-button>` dentro de un `<a>`; se usa la directiva `GenericButtonStyle` sobre el nativo.

---

## 7. Flujo de extremo a extremo

1. Usuario abre una guía del Centro de ayuda (`/help?article=12.3`).
2. Frontend consulta `GET /api/llm/v1/help/features/12.3`.
3. Backend responde con `HelpFeatureDetail`, incluyendo `route` (`string` o `null`).
4. `HelpCenterPageComponent` resuelve:
   - `resolveHelpScreenPath(detail.route)` → si es válido, lo usa.
   - si es `null` o inválido, `helpScreenRoute(audience, number)` como fallback.
   - si ninguno tiene valor, `manualScreenPath()` es `null`.
5. Se pasa `screenPath` a `HelpArticleComponent`.
6. Template renderiza el botón «Abrir la pantalla» con `[routerLink]="path"` solo si hay ruta.
7. Usuario hace clic → navegación interna de Angular a la pantalla de destino.

---

## 8. Pruebas (Vitest)

| Spec                                 | Qué cubre                                                                                                                                                                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve-help-screen-path.spec.ts`   | Ruta válida (`/admin/alerts`) → devuelve la ruta. `null` / `undefined` / vacío → `null`. Rutas inválidas (`http://`, `//`, `javascript:`, `..`, espacios, query string) → `null`. Path por encima del límite (200 chars) → `null`. |
| `help-screen-routes.spec.ts`         | Solo apunta a screens que el backend conoce; `helpScreenRoute('ADMIN', '12.3')` → `/admin/alerts`; desconocido → `null`.                                                                                                           |
| `help-article.component.spec.ts`     | Sin ruta → no renderiza «Abrir la pantalla». Con `screenPath='/admin/alerts'` → renderiza botón.                                                                                                                                   |
| `help-center-page.component.spec.ts` | Composición `resolveHelpScreenPath(detail.route) ?? helpScreenRoute(...)`; oculta botón con ruta inválida del backend.                                                                                                             |

---

## 9. Riesgos y mitigaciones

| Riesgo                                                           | Mitigación                                                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| El backend devuelve una ruta que el frontend no tiene registrada | `resolveHelpScreenPath` devuelve `null`; se cae al fallback o se oculta el botón. Nunca se navega a una ruta inexistente.              |
| El PDF no trae ruta                                              | `detail.route` es `null`; se usa el mapa local de fallback.                                                                            |
| Cambio de router del frontend (rutas lazy-loaded)                | No se camina `router.config`; la validación es por patrón de string, ajena a la carga lazy.                                            |
| Dos guías con el mismo título en el backend                      | El backend lo impide con `UNIQUE (audience, title_key)`. El frontend no ve duplicados.                                                 |
| Título de una guía cambia y la ruta se pierde                    | El backend la devuelve como `null`; aparece como huérfana en la consola de manuales. El botón se oculta, nunca apunta a otra pantalla. |

---

## 10. Notas de implementación

- El contrato de lectura (`GET /help/features/{number}`) ya existe y el frontend ya lo consume; no se modificó ni una línea de TypeScript ni de template para agregar `route`.
- El debate «tabla aparte vs dentro del manual» es exclusivamente de backend/modelo de datos. El frontend es indiferente: recibe el mismo campo `route` independientemente de dónde lo lea el backend.
- `help-screen-routes.ts` y `helpScreenRoute()` se mantienen como fallback mientras el backend no devuelva `route` en todos los ambientes. Cuando el campo esté en vivo en todos los ambientes, se borra la tabla y su spec (ver fase 4 del SDD base `SPEC-help-center-manual-sections.md`).
- No se implementa pantalla de ABM de rutas en el frontend: esa responsabilidad pertenece a la consola de manuales (PR #2359), usando los endpoints `GET / PUT / DELETE /help/routes` definidos en el anexo al SDD 16.
