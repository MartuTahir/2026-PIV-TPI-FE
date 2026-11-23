# Frontend — card de meta: maquetación y estados visuales

Issue de Taiga #11155 (relacionada con la US-9480). Pantalla: listado de metas colaborativas del profesor, vista de tarjetas (`/marketplace/manage/:courseId/goals`). El backend no se toca.

## Qué cambia

- Cada meta se ve como **una sola card**: el marco (borde, radio, fondo, padding, sombra) es el de `generic-card`. El hover y el foco resaltan ese único borde.
- Las cards de una misma fila tienen **la misma altura**, y cada fila mide lo que su card más alta, no lo que la más alta de toda la grilla. Las acciones quedan siempre al pie de la card.
- Una meta `OPEN` avisa cuando **cierra pronto** y cuando su **cierre está en proceso**.
- Una meta cuyo monto confirmado **supera el objetivo** lo muestra.
- La vista de lista (tabla) muestra los mismos avisos que las cards: la guía de listados pide los mismos datos en las dos vistas.
- La fecha de cierre se muestra en la hora correcta en la card, en la tabla y en el detalle de la meta.

## Estado del cierre (solo metas `OPEN`)

Se calcula en el navegador a partir de `closesAt` y del reloj, no con `remainingSeconds`: ese valor se calcula en el servidor y queda congelado hasta que se recarga la página.

| Situación         | Condición                       | Badge                      | Texto del cierre                       |
| ----------------- | ------------------------------- | -------------------------- | -------------------------------------- |
| En curso          | faltan más de 24 h              | —                          | fecha y tiempo restante, igual que hoy |
| Cierra pronto     | faltan 24 h o menos, y más de 0 | "Cierra pronto" (gold)     | fecha y horas restantes                |
| Cierre en proceso | `closesAt` ≤ ahora              | "Cierre en proceso" (gold) | solo la fecha, sin cuenta regresiva    |

- La ventana de 24 h es la misma que usa tpi-market para la notificación de "cierra pronto" (`market.goals.closing-soon`, PT24H), así el profesor ve el aviso cuando se manda la notificación.
- "Cierre en proceso" y no "Vencida": `GoalClosureJob` cierra cada 30 s las metas vencidas y las pasa a `SETTLING`, `FUNDED` o `FAILED`. Una meta `OPEN` con la fecha pasada está esperando ese job; todavía no se sabe si se financió o falló.
- Las metas que no están `OPEN` no muestran ninguno de estos dos badges.
- La página del listado actualiza el reloj cada 30 s, como el catálogo del profesor, así una card abierta en pantalla pasa sola de "en curso" a "cierra pronto" y a "cierre en proceso".

## Objetivo superado

- Condición: `confirmedAmount > targetAmount`. Llegar justo al objetivo (100 %) no cuenta.
- Badge "Objetivo superado" y el porcentaje real calculado con los montos, redondeado hacia abajo como lo hace el backend (500 / 200 → 250 %). Ese mismo texto se anuncia como `aria-valuetext` de la barra.
- La barra se ve llena, con un tono distinto al de una meta en curso.
- En `develop`, tpi-market ya no deja superar el objetivo: `GoalContributionCalculator` recorta cada aporte a lo que falta, el objetivo no se puede bajar por debajo de lo comprometido y `progressPercent` tiene tope en 100. Este indicador es defensivo, para datos anteriores a esas reglas o para un backend desplegado más viejo, que es donde se vio "500 / 200 · 250 %".

## Fecha de cierre

`closesAt` llega como `LocalDateTime` sin zona y está en UTC (los contenedores de tpi-market corren en UTC). Leerlo con `new Date(closesAt)` lo toma como hora local y corre el cierre 3 h en Argentina. La card, la tabla y la página de detalle pasan a leerlo con `parseMarketDateTime` (`data-access/offer-publication.ts`), que es lo que ya hacen las ofertas.

## Piezas

| Pieza                            | Lugar                                         | Qué hace                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `goalDeadlineState(goal, now)`   | `marketplace/data-access/goal-deadline.ts`    | `'RUNNING' \| 'CLOSING_SOON' \| 'CLOSING'` para una meta `OPEN`, `null` para cualquier otra. Lee `closesAt` con `parseMarketDateTime`; sin fecha legible devuelve `'RUNNING'`.                               |
| `goalRemainingMs(goal, now)`     | `marketplace/data-access/goal-deadline.ts`    | Milisegundos hasta el cierre, o `undefined` sin fecha legible. Reemplaza a `remainingSeconds` para la cuenta regresiva.                                                                                      |
| `goalOverTargetPercent(goal)`    | `marketplace/data-access/goal-deadline.ts`    | El porcentaje real (redondeado hacia abajo) cuando `confirmedAmount > targetAmount`, o `null` si no supera el objetivo o el objetivo no es positivo.                                                         |
| `GoalCardComponent`              | `marketplace/ui/goal-card/`                   | Nuevo `now = input<Date>()`. Suma los badges de cierre y de objetivo superado a la fila de badges; con el objetivo superado la barra pasa a `tone="success"` y muestra el porcentaje real. Sin marco propio. |
| `CourseGoalsManagePageComponent` | `marketplace/pages/course-goals-manage-page/` | `now = signal(new Date())` con un `setInterval` de 30 s que se limpia con `DestroyRef`, igual que `catalog-manage-page`. Se lo pasa a cada card. Sin `grid-auto-rows: 1fr`.                                  |
| `GoalDetailManagePageComponent`  | `marketplace/pages/goal-detail-manage-page/`  | `formattedDeadline` lee `closesAt` con `parseMarketDateTime`. Nada más cambia.                                                                                                                               |

El marco único es el de `generic-card`, sin `::ng-deep` (regla UI-004 de `docs/skills/ui-review`): el host `generic-card` es una grilla de alto completo, así la `.tpi-card` de adentro se estira sola, y el contenido va en un `.goal-card` propio en columna, sin borde, fondo ni padding. El resaltado de hover y foco es el mismo que el kit usa en `GenericContentCard`: un brillo `--focus-glow` con `box-shadow` sobre `generic-card`. `GenericContentCard` en sí no sirve acá: admite badges o una métrica (no las dos) y una sola acción al pie.

## Reglas

- Solo componentes `Generic*` del kit (`GenericCard`, `GenericBadge`, `GenericProgress`); sin cards, badges ni barras propias.
- La card sigue siendo presentacional: recibe la meta y el instante actual por `input()`; el reloj lo tiene la página.
- La lógica de los estados vive en funciones puras de `data-access/`, testeables sin `TestBed`.
- Textos en `marketplace.goals.manage.*` de `es.json` y `en.json`.

## Fuera de esta issue

| Tema                                      | Dónde va                |
| ----------------------------------------- | ----------------------- |
| Montos sin tope y sin separador de miles  | Issue #11154            |
| Aportantes con UUID y título duplicado    | Issue #11156            |
| Estados de cierre en la página de detalle | Solo se corrige la hora |

## Pruebas

- Funciones de estado: en curso, justo en el borde de 24 h, cierra pronto, justo en el cierre, cierre en proceso; meta no `OPEN` sin badges; fecha con y sin zona; objetivo igual y mayor al monto; objetivo en 0.
- `goal-card.component.spec.ts`: muestra cada badge en su caso y ninguno en una meta en curso; con el objetivo superado muestra 250 % y el `aria-valuetext`; la fecha se muestra en UTC convertida a la hora local.
- `course-goals-manage-page.component.spec.ts`: la fila de la tabla muestra el aviso de cierre, el % real y la fecha en UTC.
- `goal-detail-manage-page.component.spec.ts`: la fecha de cierre se lee en UTC.
