<!-- ui-review -->

## Revisión de UI

Auditado con el kit `@2026-p4-fe/ui` 0.13.0.

Sin bloqueantes nuevos del harness.

### En las líneas que agrega o cambia este PR

| Archivo                                                                                           | Línea | Regla  | Cambio                                        |
| ------------------------------------------------------------------------------------------------- | ----- | ------ | --------------------------------------------- |
| `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html` | 169   | UI-044 | `[actions] + (actionClick) (menú ⋮ por fila)` |

| Regla  | Qué es                            | Usa hoy                      | Cambiar por                                   | Veces |
| ------ | --------------------------------- | ---------------------------- | --------------------------------------------- | ----- |
| UI-044 | Columna de acciones armada a mano | `genericTableCell="actions"` | `[actions] + (actionClick) (menú ⋮ por fila)` | 1     |

Revisión humana: H-01, H-02, H-03, H-04, H-05, H-06, H-07, H-08, H-09, H-10 (ver `docs/skills/ui-review/rules.md`).
