# Auditoría 2026-10-27: hallazgos por tema

La auditoría de la app (`develop` en `dccf82ba5`, informe completo en [`../app-audit-2026-10-27.md`](../app-audit-2026-10-27.md)) separada por causa de raíz. Cada hallazgo está en **un solo documento**, el de su causa principal, así cada tema se puede encarar como una tarea con un arreglo de fondo en el core y una lista de pantallas a corregir.

Cómo se asignó cada hallazgo: primero por su categoría de la auditoría (por ejemplo "Error duplicado" va a Canal único de errores) y, en la categoría "Otro", por su contenido. Lo que nace de leer `value()` sin `hasValue()` va siempre a Lectura segura de datos, sea cual sea su categoría, porque se arregla con el mismo cambio.

| #   | Tema                                                                  | Alta   | Media   | Baja    | Total    |
| --- | --------------------------------------------------------------------- | ------ | ------- | ------- | -------- |
| 1   | [Canal único de errores](01-single-error-channel.md)                  | 0      | 230     | 49      | 279      |
| 2   | [Lectura segura de datos](02-safe-data-reads.md)                      | 10     | 30      | 12      | 52       |
| 3   | [Textos de error](03-error-messages.md)                               | 1      | 69      | 71      | 141      |
| 4   | [Estados de error y vacío](04-error-and-empty-states.md)              | 1      | 56      | 62      | 119      |
| 5   | [Persistencia y pérdida de datos](05-persistence-and-data-loss.md)    | 14     | 41      | 41      | 96       |
| 6   | [Botones y navegación rotos](06-broken-buttons-and-navigation.md)     | 6      | 30      | 23      | 59       |
| 7   | [Acciones y confirmaciones](07-actions-and-confirmations.md)          | 0      | 26      | 66      | 92       |
| 8   | [Indicadores de carga](08-loading-indicators.md)                      | 0      | 3       | 33      | 36       |
| 9   | [Accesibilidad](09-accessibility.md)                                  | 1      | 11      | 86      | 98       |
| 10  | [Textos e i18n](10-copy-and-i18n.md)                                  | 0      | 3       | 29      | 32       |
| 11  | [Datos y lógica incorrectos](11-wrong-data-and-logic.md)              | 1      | 19      | 32      | 54       |
| 12  | [Consistencia visual y uso del kit](12-visual-consistency-and-kit.md) | 0      | 2       | 44      | 46       |
|     | **Total**                                                             | **34** | **520** | **548** | **1104** |

**Orden sugerido para encararlos:** 02 (lectura segura) y 01 (canal único) primero, porque son cambios en el core que resuelven cientos de casos. Después 05 (pérdida de datos) y 11 (datos incorrectos), que son los de más impacto para la persona. Después 04, 06 y 07, y al final 03, 08, 09, 10 y 12.
