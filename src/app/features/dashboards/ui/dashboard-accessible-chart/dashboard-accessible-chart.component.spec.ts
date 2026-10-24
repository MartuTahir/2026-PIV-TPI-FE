import '@angular/compiler';
import { describe, expect, it } from 'vitest';

import { DashboardAccessibleChartComponent } from './dashboard-accessible-chart.component';

describe('DashboardAccessibleChartComponent', () => {
  it('is defined as an Angular component class', () => {
    expect(DashboardAccessibleChartComponent).toBeDefined();
    expect(typeof DashboardAccessibleChartComponent).toBe('function');
  });

  it('exposes the component name conforming to the contract', () => {
    expect(DashboardAccessibleChartComponent.name).toBe('DashboardAccessibleChartComponent');
  });
});
