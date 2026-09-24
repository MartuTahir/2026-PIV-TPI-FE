// @vitest-environment jsdom
import '@angular/compiler';
import { beforeEach, describe, expect, it } from 'vitest';
import { AdminDashboardHomeComponent } from './admin-dashboard-home.component';

describe('AdminDashboardHomeComponent', () => {
  let component: AdminDashboardHomeComponent;

  beforeEach(() => {
    component = new AdminDashboardHomeComponent();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should render all 4 main KPIs in the Bento Grid', () => {
    const kpis = component.kpis();
    expect(kpis.length).toBe(4);
    expect(kpis.some(k => k.id === 'kpi-params' && k.value === 14)).toBe(true);
  });

  it('should render all 5 quick navigation cards', () => {
    const cards = component.navCards();
    expect(cards.length).toBe(5);
    expect(cards.some(c => c.route === '/admin/parameters')).toBe(true);
    expect(cards.some(c => c.route === '/admin/users')).toBe(true);
    expect(cards.some(c => c.route === '/admin/audit')).toBe(true);
    expect(cards.some(c => c.route === '/admin/events')).toBe(true);
    expect(cards.some(c => c.route === '/admin/ingestion')).toBe(true);
  });

  it('should display error message when errorMessage signal is set (FE-5a)', () => {
    component.setError('Error 500 al conectar con el microservicio');
    expect(component.errorMessage()).toBe('Error 500 al conectar con el microservicio');
  });

  it('should reset error and activate loading on retry() (FE-5a)', () => {
    component.setError('Error previo');
    component.retry();

    expect(component.errorMessage()).toBeNull();
    expect(component.loading()).toBe(true);
  });
});
