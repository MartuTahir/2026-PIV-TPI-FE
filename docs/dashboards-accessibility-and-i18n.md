# Guía de Accesibilidad e i18n para Dashboards (F6)

> **Responsable:** Regina Cerasulo (Dev 7 / Dev 8)  
> **Apoyo:** Joaquín Cortez  
> **Contexto:** Tarea transversal `F6` del plan de dashboards (`docs/Contracts/dashboards/dashboards-plan.md` y `dashboards-reparto.md`).  
> **Aplica a:** Módulos A (Mateo), B (Damián), C (Joaquín), D (Damián), E (Mateo), F (Regina), G (Regina), H (Luciano).

---

## 1. Principio Mandatorio: WCAG 2.2 AA en Gráficos

El estándar de accesibilidad del proyecto (`docs/skills/accessibility/SKILL.md`) y las pautas WCAG 2.2 AA establecen:

1. **No transmitir información únicamente por color:** Los gráficos visuales (`GenericChart` y `GenericTimeChart`) usan colores de series y canvas/SVG que no son interpretables por lectores de pantalla ni por usuarios con visión reducida o daltonismo.
2. **Alternativa textual y tabular obligatoria:** Todo gráfico requiere un texto descriptivo (`caption`) y una representación en tabla de datos accesible equivalente.
3. **Semántica nativa y componentes del kit:** Se deben preferir los componentes accesibles de `@2026-p4-fe/ui` cuando exista uno adecuado para el caso. Si el kit no ofrece un componente que resuelva la necesidad, se deben usar elementos HTML nativos con semántica correcta (por ejemplo, `<button>` para acciones y `<table>` para datos tabulares). WCAG no prohíbe los controles nativos.

Para resolver esto sin que cada desarrollador deba reinventar la rueda, se creó el componente contenedor:
`DashboardAccessibleChartComponent` (`src/app/features/dashboards/ui/dashboard-accessible-chart/`).

---

## 2. Uso de `DashboardAccessibleChartComponent`

El componente envuelve `<generic-chart>` y genera automáticamente una vista conmutada a `<generic-table>` mediante `<generic-view-toggle size="control">`.

### Ejemplo de integración en cualquier módulo

```typescript
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GenericChartPoint, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';
import { I18nPort } from '../../../../core/i18n';
import { DashboardAccessibleChartComponent } from '../../ui/dashboard-accessible-chart/dashboard-accessible-chart.component';

@Component({
  selector: 'app-my-xp-chart',
  standalone: true,
  imports: [DashboardAccessibleChartComponent],
  template: `
    <app-dashboard-accessible-chart
      chartType="line"
      [title]="chartTitle()"
      [caption]="chartCaption()"
      [chartData]="chartPoints()"
      [tableColumns]="columns()"
      [tableRows]="rows()"
      [height]="280"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyXpChartComponent {
  private readonly i18n = inject(I18nPort);

  protected readonly chartTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.myProgress.charts.xpHistory.title');
  });

  protected readonly chartCaption = computed(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.myProgress.charts.xpHistory.caption');
  });

  protected readonly chartPoints = computed<GenericChartPoint[]>(() => [
    { label: 'Sem 1', value: 100 },
    { label: 'Sem 2', value: 250 },
    { label: 'Sem 3', value: 450 },
  ]);

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'label', header: this.i18n.t('dashboards.myProgress.charts.xpHistory.dateCol') },
      {
        key: 'value',
        header: this.i18n.t('dashboards.myProgress.charts.xpHistory.xpCol'),
        align: 'right',
      },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => this.chartPoints());
}
```

### Características que provee gratis:

- **Alternancia accesible:** Interruptor "Gráfico" / "Tabla accesible" mediante `GenericViewToggle`.
- **Soporte para lectores de pantalla:** Mensaje con aviso `tpi-sr-only` explicando que la tabla accesible está disponible.
- **Manejo de estado vacío:** Si no hay datos, muestra de forma estándar `GenericEmptyState` con el texto localizado de `dashboards.common.empty`.
- **Reflow y Zoom 200%:** Diseño adaptable para viewports reducidos (320px) sin overflow horizontal.

---

## 3. Catálogo de Claves i18n (`src/assets/i18n/{es,en}.json`)

Todas las claves del módulo residen bajo el namespace raíz `"dashboards"`:

| Sección                      | Descripción                                       | Claves principales                                                                                                                                           |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dashboards.common.*`        | Textos generales, estados de carga y error        | `loading`, `loadError`, `retry`, `empty`, `period`, `from`, `to`, `filter`, `chartView`, `tableView`, `toggleViewLabel`                                      |
| `dashboards.myProgress.*`    | Métricas y gráficos del alumno (Módulo A)         | `cards.xp.*`, `cards.streak.*`, `cards.lives.*`, `cards.coins.*`, `cards.grade.*`, `cards.ranking.*`, `charts.xpHistory.*`, `charts.gradeBreakdown.*`        |
| `dashboards.studentDetail.*` | Detalle individual visto por docente (Módulo B)   | `title`, `cohortComparison`, `riskStatus.*`, `attendanceDetail.*`                                                                                            |
| `dashboards.course.*`        | Métricas de curso y cohorte (Módulos C, D, E, F)  | `kpis.*`, `charts.gradeDistribution.*`, `charts.weeklyActivity.*`, `charts.riskBreakdown.*`, `charts.aiConsumption.*`, `charts.economy.*`, `charts.survey.*` |
| `dashboards.platform.*`      | Métricas institucionales agregadas (Módulos G, H) | `users.*`, `cohorts.*`, `globalAi.*`, `globalEconomy.*`                                                                                                      |
| `dashboards.a11y.*`          | Avisos de accesibilidad para lectores de pantalla | `chartDescriptionNotice`, `tableSummary`, `srOnlyChartTitle`                                                                                                 |

---

## 4. Checklist para Pull Requests de Dashboards

Antes de abrir un PR con un nuevo dashboard o gráfico:

- [ ] Todo gráfico usa `DashboardAccessibleChartComponent` o proporciona una tabla alternativa con `GenericTable`.
- [ ] No se utilizan colores como único indicador (ej: los niveles de riesgo van acompañados de etiquetas textuales).
- [ ] Las nuevas claves i18n existen idénticas en `es.json` y `en.json` (sin valores vacíos).
- [ ] Se ejecutó y pasó exitosamente:
  ```powershell
  npx vitest run src/app/core/i18n/dictionaries.spec.ts
  npm run check:fast
  npm run check:ui-kit
  npm run check:tokens
  ```
