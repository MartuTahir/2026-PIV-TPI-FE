import { KpiDashboardService } from './kpi-dashboard.service';

describe('KpiDashboardService', () => {
  let service: KpiDashboardService;

  beforeEach(() => {
    service = new KpiDashboardService();
  });

  it('starts in stub mode with a sample KPI', () => {
    expect(service.useStub).toBe(true);
    expect(service.kpi()).not.toBeNull();
  });

  it('exposes the aggregated sample fields', () => {
    const kpi = service.kpi()!;
    expect(kpi.responses).toBeGreaterThan(0);
    expect(kpi.distribution['5']).toBeDefined();
  });
});
