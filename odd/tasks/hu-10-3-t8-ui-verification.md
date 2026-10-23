# HU-10.3-T8: verificación de UI del destino de ejecución

Estado: **hecha el 23/10.** Revisa la parte de front de HU-10.3 en la pantalla «Ejecución y límites» de la configuración de corrección automática (`src/app/features/challenges/practical-challenges/auto-grading/`): el selector de destino, sus estados bloqueados y el mensaje de rechazo.

## Qué se revisó y por qué

T6 hace que el destino elegido se asigne antes de publicar y que se vea por qué se rechazó. T8 comprueba que esa parte cumple las reglas de UI del equipo: kit `@2026-p4-fe/ui`, heurísticas de Nielsen y accesibilidad. Alcance: solo lo que cambió HU-10.3 (diff contra `develop`).

## Resultado de `ui:review`

`npm run ui:review:pr` sobre el diff de la rama: **sin bloqueantes y sin sugerencias** en las líneas que cambia la HU. Los dos `@let` de la pantalla llevan `ui-review: @let declaration, not visible text`. Se corrió sobre el diff y no sobre todo `challenges/` porque el resto del módulo no lo toca esta HU.

## Heurísticas de Nielsen (0 = sin problema, 4 = catastrófico)

| #                               | Puntaje | Evidencia                                                                                                                                                                                                                                          |
| ------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Estado del sistema           | 1       | El rechazo se anuncia como alerta (`generic-callout` danger con `live` por defecto, rol `alert`) en `execution-limits-form.component.html`; Publicar no avanza hasta que el Sandbox acepta (`requestPublish` en `auto-grading-page.component.ts`). |
| 2. Lenguaje del usuario         | 0       | Los textos del destino no muestran códigos 409/422 ni nombres de enum (`autoGrading.target.*` en es/en).                                                                                                                                           |
| 3. Control y libertad           | 1       | Si se rechaza, el formulario queda abierto con el motivo y no se publica nada; se puede elegir otro destino o cancelar.                                                                                                                            |
| 4. Consistencia                 | 0       | Solo `GenericCallout`, `GenericSegmented` y `GenericSelect` del kit; ningún color ni tamaño literal.                                                                                                                                               |
| 5. Prevención de errores        | 1       | El destino bloqueado muestra su motivo («Ya hay entregas de alumnos…») en vez de quedar deshabilitado sin explicación.                                                                                                                             |
| 6. Reconocer en vez de recordar | 0       | Las opciones están a la vista en el segmentado con su etiqueta.                                                                                                                                                                                    |
| 7. Flexibilidad                 | 0       | No aplica a un solo selector.                                                                                                                                                                                                                      |
| 8. Diseño minimalista           | 1       | Muestra un solo mensaje a la vez: el error reemplaza al aviso de bloqueo (`@if` / `@else if`).                                                                                                                                                     |
| 9. Diagnosticar y recuperarse   | 1       | `unavailable`: «El destino elegido ya no está disponible. Elegí otro y probá de nuevo.» y `saveFailed` dicen qué pasó y cómo seguir.                                                                                                               |
| 10. Ayuda                       | 1       | La pantalla ya tiene `app-help-hint` en el bloque de límites; el selector de destino no suma ayuda propia.                                                                                                                                         |

Ningún puntaje llega a 3, así que no quedó nada por corregir. El hallazgo que sí había (un rechazo mostrado como párrafo sin alerta y sin decir cómo seguir) se arregló antes en `884ea75ac`.

## i18n

Clave que agrega la HU: `autoGrading.target.unavailable`, con texto real en `es.json` y `en.json`. Las claves `saveFailed` y `locked` ya existían.

## Lo que no se pudo verificar

1. **Foco, orden de tabulación y Esc:** no se probó con navegador en esta revisión. El kit resuelve el foco del segmentado, pero no se comprobó a mano.
2. **320 px y 200 % de zoom:** sin navegador no se midió. El callout compacto usa `overflow-wrap: anywhere` según el kit, lo que apunta a que no desborda, pero no está comprobado.
3. **Lector de pantalla:** se verificó el rol `alert` por el código del kit, no escuchando el anuncio.
4. **`/impeccable`:** no está instalado en este repo (no figura en `package.json`), por eso la auditoría fue manual con las guías `nielsen-heuristics` y `accessibility`.

## Cuándo está lista

Cuando el PR pasa `verify`, lo revisa otra persona del equipo y los puntos 1 a 3 de «Lo que no se pudo verificar» se miran en un navegador antes del merge.
