# Unificación de UI: guía para cada grupo

Cada grupo unifica **sus propias pantallas** (`src/app/features/<feature>/`). Las reglas están en
[`rules.md`](./rules.md) y la herramienta en [`SKILL.md`](./SKILL.md).

## 1. Auditá tu módulo

1. `npm install` (el kit tiene que coincidir con el de `package.json`).
2. `npm run ui:review -- <feature> --out docs/skills/ui-review/reports/<feature>.md`
3. Leé el informe: **Bloqueantes del harness** (deuda congelada que hay que bajar), **Qué cambiar**,
   **Por archivo**, **Revisión humana** y **Siguientes PRs**.
4. Revisá a mano los estados de carga, vacío y error de cada pantalla con datos remotos usando
   [`CHECKLIST-ESTADOS.md`](./CHECKLIST-ESTADOS.md).

## 2. Arreglá en PRs chicos

1. Una rama por PR desde `develop`: `feature/ui-unify-<feature>-<pantalla>`.
2. Tomá el primer PR sugerido del informe. Menos de 400 líneas cambiadas por PR.
3. Solo presentación: no toques lógica, servicios ni stores. Si cambiás un nativo por un
   `Generic*`, actualizá los specs que dependan de ese selector en el mismo PR.
4. Si el kit no tiene lo que necesitás: `npm run ui-kit:issue` y marcá la línea con `ui-kit#N`.
   No armes un componente propio.
5. Si bajó la deuda del harness: `npm run check:tokens:update` y `npm run check:ui-kit:update`.

## 3. Antes de abrir cada PR

1. `npm run ui:review:pr` y arreglá lo que aparezca en tus líneas.
2. Probá las 4 combinaciones (arcade/sobrio × claro/oscuro) y adjuntá capturas.
3. En la descripción: conteo del informe antes y después, y el checklist de la plantilla.
4. `npm run verify` en verde.

## Si usás un agente de IA

> Unificá la UI de `src/app/features/<feature>` siguiendo `docs/skills/ui-review/SKILL.md`,
> `docs/design/SKILL.md` y `AGENTS.md`. Corré `npm run ui:review -- <feature>` antes y después.
> Solo cambios de presentación; usá únicamente componentes y tokens de `@2026-p4-fe/ui`; si algo
> no existe, `npm run ui-kit:issue` y `ui-kit#N`, nunca un componente propio. No toques las escenas
> de juego. Actualizá los specs que cambien de selector. Al terminar corré `npm run verify` y
> listá lo pendiente.
