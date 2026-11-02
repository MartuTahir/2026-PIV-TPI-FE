# Plan: soportar puntos decimales en `points` — parte FRONTEND

Repo: 2026-PIV-TPI-FE, worktree `C:/Users/lantieri/orca/workspaces/2026-PIV-TPI-FE/decimal-points-frontend`, rama `feature/decimal-points-frontend` (base: `develop` @ 511e27d61).

**Contexto:** el backend (tpi-sandbox) ya acepta `points` decimal en `grading.yml`, validado y mergeable (`GradingSuite.points` ahora es `BigDecimal`, con `compareTo()` en vez de `==`/`!=` para la suma-a-100). Esta parte del plan es SOLO el frontend — no tocar nada de tpi-sandbox.

**No pushear ni abrir PR hasta que el usuario vea esto andando en el navegador.**

## Cambios

### `.../auto-grading/data-access/cards/card-validation.ts`

- `pointsError()`: sacar la rama `if (!Number.isInteger(points)) return 'notInteger';`. Dejar solo `required` (points === null) y `min` (points <= 0, o el mínimo que corresponda).
- `CardPointsError` type: sacar `'notInteger'` del union type (queda `'required' | 'min'`).

### i18n — borrar la clave en las 3 locales (`src/assets/i18n/es.json`, `en.json`, `pt.json`)

- Clave `pointsNotInteger` (buscar el texto exacto con `grep -n "pointsNotInteger"` en cada archivo, está cerca de `pointsRequired`/`pointsMin`). Ya no se usa, borrarla.

### `.../ui/test-card/test-card.component.html`

- El `generic-input` de "Puntos" (buscar `data-testid="points"` o el input asociado a `card().points`): cambiar `[step]="1"` a `[step]="0.01"`.

### `.../ui/test-card/test-card.component.ts`

- `pointsText()`: redondear a 2 decimales antes de interpolar (`Number(points.toFixed(2))`), para que `33.333333` no se vea feo. Los valores enteros (`25`) se siguen mostrando igual (`.toFixed(2)` en un entero seguido de `Number()` lo deja limpio, ej. `25`).

### `.../data-access/auto-grading.store.ts`

- Buscar `!== 100` (comparación exacta de la suma de puntos contra 100). Cambiar a comparación con tolerancia: `Math.abs(total - 100) > 0.005`. Hacer lo mismo en cualquier otro punto del mismo archivo que compare la suma exacta contra 100.

## NO tocar en esta vuelta (decisión ya tomada, no es ambigüedad)

- `.../data-access/cards/class-distribution.ts` — `calculateEvenClassPoints()`: sigue repartiendo con enteros (`Math.floor`/resto). No se toca, es una decisión de producto aparte.
- Todo lo demás que solo mueve el `number` sin asumir entero (serializador YAML, stores, totales) — ya confirmado que no necesita cambios.

## Verificación (antes de avisar que está listo)

1. `npm run verify` (lint + formato + tests) — 0 fallas.
2. Verificación visual real en el navegador, en la pantalla de auto-grading de un desafío (ej. `http://localhost:4200/challenges/practical/edit/demo-auto-grading`, logueado como profesor — credenciales del mock de auth: `profesor@utn.edu.ar` / `profesor123`, 2FA bypass `000000`):
   - Poner puntos decimales en 2-3 pruebas que sumen exactamente 100 (ej. 33.33 / 33.33 / 33.34) y confirmar que NO aparece el error de "tiene que ser un número entero" (ya no debería existir ese mensaje) y que el total "100 / 100 puntos" lo reconoce como válido.
   - Poner una suma que NO dé 100 (ej. 33.33 / 33.33 / 33.33 = 99.99) y confirmar que SIGUE mostrando el error de que no suma 100.
   - Abrir "Ver YAML y cambios" y confirmar que el YAML generado muestra los decimales correctamente (ej. `points: 33.33`, no `points: 33.329999999999998` ni redondeado mal).
3. Sacar screenshot del resultado funcionando para mostrarle al usuario.

## Al terminar

Commitear localmente (conventional commits, inglés, sin atribución de IA) pero NO pushear. Reportar: resultado de `npm run verify`, qué se vio en el navegador (con capturas si es posible), y cualquier ambigüedad encontrada que el plan no cubra.
