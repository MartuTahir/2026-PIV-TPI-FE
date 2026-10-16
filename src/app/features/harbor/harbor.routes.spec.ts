import { HARBOR_ROUTES } from './harbor.routes';
import { HarborPageComponent } from './pages/harbor-page/harbor-page.component';

describe('HARBOR_ROUTES', () => {
  it('exposes the harbor page at the root and cohort paths', () => {
    expect(HARBOR_ROUTES.length).toBe(2);
    expect(HARBOR_ROUTES[0].path).toBe('');
    expect(HARBOR_ROUTES[0].component).toBe(HarborPageComponent);
    expect(HARBOR_ROUTES[1].path).toBe(':cohortId');
    expect(HARBOR_ROUTES[1].component).toBe(HarborPageComponent);
  });
});
