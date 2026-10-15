import { HARBOR_ROUTES } from './harbor.routes';
import { HarborPageComponent } from './pages/harbor-page/harbor-page.component';

describe('HARBOR_ROUTES', () => {
  it('exposes the harbor page at the mount path', () => {
    expect(HARBOR_ROUTES.length).toBe(1);
    expect(HARBOR_ROUTES[0].path).toBe('');
    expect(HARBOR_ROUTES[0].component).toBe(HarborPageComponent);
  });
});
