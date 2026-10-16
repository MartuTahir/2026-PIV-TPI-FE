# Ayuda contextual (help-hint): guía para cada grupo

El botón **(i)** abre una definición corta (de 1 a 3 pasos) junto a un concepto de la pantalla.
Cada grupo lo pone en **sus propias pantallas** (`src/app/features/<feature>/`). El componente ya
existe en `src/app/core/ui/help-hint/`: no hay que armarlo. Las reglas completas están en
[`SKILL.md`](./SKILL.md).

## Lo más importante

> **El texto final de cada definición es tuyo.** La skill investiga y te sugiere, con la fuente de
> cada dato, pero no decide qué dice la ayuda. **Revisá las definiciones una por una**: es lo que
> va a leer el alumno.

## Antes de empezar

1. `npm install` y una rama nueva desde `develop` actualizado.
2. Confirmá que existe `src/app/core/ui/help-hint/` (si no, actualizá desde `develop`).
3. Mirá `gh pr list` por si alguien más está tocando la misma pantalla.
4. Editá solo tu feature. Las pantallas de otros grupos no se tocan: se les pide.

## Paso a paso

1. **Pedile a tu agente de IA que corra la skill** (hay un texto listo más abajo).
2. **Te lista los conceptos** de tu pantalla y de dónde sale cada dato que se muestra.
3. **Te muestra una tabla de candidatos** con textos sugeridos, sus fuentes y sus dudas.
4. **Vos escribís o corregís cada definición.** Lo que no tiene fuente o es de otro servicio no se
   define salvo que lo definas vos. Tu definición queda registrada como _"definido por <tu nombre>"_.
5. **Revisás el inglés** que te propone: tenés que aprobar los dos idiomas.
6. **La skill arma los archivos y pone el botón** al lado del título, no adentro. Probalo en
   pantalla: claro y oscuro, arcade y sobrio, y un ancho angosto.
7. **Abrís un PR chico** con la lista de definiciones y sus fuentes. No hagas push sin revisar.

## Reglas rápidas

- De **1 a 3 pasos**, una oración por paso. El paso 1 es la **definición**.
- Explicá **solo lo que el alumno ve** en la pantalla. Si un estado técnico no aparece, no va.
- Comprobá que la definición coincida con **lo que muestra la pantalla** (por ejemplo, si muestra el
  saldo disponible, no lo llames "total").
- **Mismo texto para todos los roles.** La mascota aparece sola para los alumnos: no hagas nada.
- Si el dato es de otro servicio (por ejemplo, el XP en Accounting viene de Roadmap), no lo definas
  desde tu feature: preguntale a su dueño.
- Solo componentes y tokens de `@2026-p4-fe/ui`. Si falta algo: `npm run ui-kit:issue`.

## Si usás un agente de IA

> Agregá ayuda contextual a las pantallas de `src/app/features/<feature>` siguiendo
> `docs/skills/help-hint/SKILL.md`, `docs/design/SKILL.md` y `AGENTS.md`. Primero investigá y
> mostrame la tabla de candidatos con fuentes; **no escribas ningún texto de ayuda sin que yo lo
> apruebe**, uno por uno, en español y en inglés. Usá `app-help-hint` al lado de cada título, nunca
> adentro. No toques pantallas de otros grupos. Al terminar corré `npm run check:fast`, los specs
> que cambiaron y `npm run verify`, y decime qué **no** pudiste verificar.

## Dudas

Escribile al equipo UX/UI. Si falta un componente del kit, abrí el issue con `npm run ui-kit:issue`.
