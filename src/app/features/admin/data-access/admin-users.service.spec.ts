import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { AdminUsersService } from './admin-users.service';

describe('AdminUsersService (wire contract)', () => {
  let service: AdminUsersService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminUsersService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sends createUser in snake_case', () => {
    service
      .createUser({ firstNames: 'Ana', lastNames: 'Paz', email: 'a@utn.edu.ar', password: 'x' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'POST');
    expect(req.request.body).toEqual({
      first_names: 'Ana',
      last_names: 'Paz',
      email: 'a@utn.edu.ar',
      password: 'x',
    });
    req.flush({ id: 'u-1', first_names: 'Ana', last_names: 'Paz', account_status: 'ACTIVE' });
  });

  it('reads a snake_case response as camelCase', () => {
    let firstNames: string | undefined;
    service
      .createUser({ firstNames: 'Ana', lastNames: 'Paz', email: 'a@utn.edu.ar', password: 'x' })
      .subscribe(user => (firstNames = user.firstNames));

    controller.expectOne(r => r.method === 'POST').flush({ id: 'u-1', first_names: 'Ana' });

    expect(firstNames).toBe('Ana');
  });

  it('sends the delete confirmation body in snake_case', () => {
    service
      .deleteUser('u-1', { password: 'p', twoFactorCode: '123456', usernameConfirmation: 'ana' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'DELETE');
    expect(req.request.body).toEqual({
      password: 'p',
      two_factor_code: '123456',
      username_confirmation: 'ana',
    });
    req.flush(null);
  });
});
