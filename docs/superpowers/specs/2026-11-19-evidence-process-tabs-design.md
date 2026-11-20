# Diseño: pestañas "Explorar proceso" y "Origen y proceso" de la evidencia del intento

Fecha: 2026-11-19 · Alcance: solo front (`2026-PIV-TPI-FE`), sin cambios de back.
Mock aprobado: https://claude.ai/artifact/A74LUmLMSzQzHuo9AbsRkW (privado).

## Por qué

En la revisión docente (`/o/:org/challenges/practical/attempts/:id/review`, pestaña Telemetría) el
profesor tiene que poder seguir paso a paso cómo el alumno hizo el trabajo y cuánto gastó de IA. Hoy
la información está desordenada y repetida entre pestañas:

- Los turnos del tutor aparecen en el recorrido y otra vez como lista en *Uso de IA*.
- El gráfico "Resumen de evidencias" repite lo que cuentan el recorrido y "Cómo se fue armando el código".
- Los filtros secundarios del recorrido no dicen a qué categoría pertenecen: la etiqueta de
  `generic-filter-chips` es solo `aria-label` y hoy dice "Filtrar dentro de la categoría".
- Las consultas al tutor quedan como filas sueltas (pedido, respuesta, herramienta…).
- El detalle de un pedido muestra datos sueltos y un botón "Ver conversación del turno" que abre la
  conversación debajo, aunque la información ya está ahí.

## Objetivos

1. **Explorar proceso** = cómo trabajó, paso a paso.
   - Aviso de señales (sin cambios).
   - Banda de `generic-stat`: duración, código (cambios y ejecuciones de tests) y **gasto de IA**
     (tokens, pasos, turnos usados / límite con la barra de `generic-stat`).
   - Recorrido como protagonista. Sale el gráfico "Resumen de evidencias" (`app-evidence-telemetry`).
2. **Origen y proceso** = el intento completo en números.
   - Origen del código y Cómo usó la IA lado a lado en pantallas anchas; Cómo se fue armando el código
     a todo el ancho.
   - *Uso de IA* pierde la lista de turnos (vive en el recorrido) y gana una tabla de **gasto por modo**
     (turnos, pasos, tokens de entrada / salida, total contra el límite) con `generic-table`.
3. **Filtros**: un texto visible "Dentro de {categoría}" sobre los filtros secundarios, con una
   aclaración de cómo agrupa; el `aria-label` del grupo dice lo mismo.
4. **Una fila por turno de IA** (tutor, consulta o agente): pedido del alumno entre comillas, qué hizo
   y su gasto (tokens · pasos). Con un filtro secundario de Tutor IA activo (p. ej. "Pedidos del
   alumno") el agrupamiento se apaga y se listan los eventos uno por uno.
5. **Detalle de un turno**: la conversación con `generic-chat` directamente, sin botón; los pasos del
   agente como lista entre bloques de chat (como hoy `app-evidence-ai-turn`); una línea de gasto del
   turno; los datos técnicos del evento plegados en `generic-disclosure`. Si se eligió un pedido suelto,
   arriba un bloque "Pedido elegido" (hora, texto, gasto) porque `generic-chat` no resalta mensajes.

## No objetivos

- Costo en dinero: "gasto" son tokens, pasos y turnos contra el límite (decisión del usuario).
- Cambios en back, permisos, marcas, Devolución, Comparación o la evidencia registrada.
- Gráficos nuevos: quedan la cronología del recorrido y el gráfico de "Cómo se fue armando el código"
  que ya existen.

## Anti-objetivos

- Componentes propios que dupliquen el kit: todo con `@2026-p4-fe/ui` (si falta algo, issue al kit
  con `npm run ui-kit:issue` y marca `ui-kit#N`).
- Perder evidencia: agrupar u ocultar filas nunca borra eventos; siguen a un clic o con filtros.
- Romper el salto desde una señal o una marca a su evento (`reveal` / `highlightEventId`).

## Restricciones

- Angular 22 zoneless, signals, `input()`/`output()`, OnPush; `docs/design/SKILL.md` y
  `docs/skills/ui-standardization/SKILL.md`; accesibilidad WCAG 2.2 AA.
- i18n en `es.json`, `en.json` y `pt.json`; tokens de diseño, sin colores ni tamaños literales.
- Sin `Co-Authored-By` en commits (lo rechaza el hook).
- La pantalla también se usa fuera de la revisión (seguimiento, `embedded = false`): el cambio aplica a
  ambas.

## Enfoques considerados

- **A. Dos pestañas con roles distintos (elegido).** Explorar = paso a paso con gasto resumido;
  Origen = análisis con gasto detallado. Cada dato aparece una vez (el total del gasto aparece resumido
  en una y desglosado en la otra).
- B. Unir ambas en una pestaña "Proceso". Sin repeticiones pero página larga (~2 pantallas) y cambio
  mayor. Descartado por el usuario.
- C. Solo deduplicar. No resuelve "paso a paso con gastos".

## Decisiones de implementación (del constructor)

- Gasto por turno: de los datos que ya trae el front (`evidence-ai-usage` / turnos del recorrido); si un
  dato no está en la página cargada, la fila lo omite en lugar de inventarlo.
- La lista de turnos del recorrido sigue usando `evidence-timeline-grouping.ts`; se extiende para que
  las consultas del tutor (sin `turnId` de agente) se agrupen por su conversación/turno.
- La tarjeta "Código" de la banda resume cambios de archivos y ejecuciones de tests.
