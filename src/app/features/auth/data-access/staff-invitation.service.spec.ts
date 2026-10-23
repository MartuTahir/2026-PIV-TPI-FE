import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { StaffInvitationService } from './staff-invitation.service';

class HttpStub {
  calls: { method: string; path: string; body?: unknown }[] = [];
  /** Whether each call asked the interceptor to skip its global error toast, in call order. */
  skipsToast: boolean[] = [];
  post<T>(path: string, body: unknown, options?: { context?: HttpContext }): Observable<T> {
    this.calls.push({ method: 'POST', path, body });
    this.skipsToast.push(options?.context?.get(SKIP_ERROR_TOAST) ?? false);
    return of({} as T);
  }
}

describe('StaffInvitationService', () => {
  it('uses the public invitation paths and binds registration to the token', () => {
    const http = new HttpStub();
    TestBed.configureTestingModule({
      providers: [StaffInvitationService, { provide: HttpGenericService, useValue: http }],
    });
    const service = TestBed.inject(StaffInvitationService);

    service.peek('secret').subscribe();
    service
      .register({
        token: 'secret',
        firstNames: 'Ana',
        lastNames: 'Paz',
        password: 'secret-pass',
        passwordConfirmation: 'secret-pass',
        termsVersion: 'v1',
      })
      .subscribe();
    service.verifyOtp('secret', '123456').subscribe();
    service.resendOtp('secret').subscribe();

    expect(http.calls).toEqual([
      {
        method: 'POST',
        path: '/api/users/public/staff-invitations/peek',
        body: { token: 'secret' },
      },
      {
        method: 'POST',
        path: '/api/users/public/staff-invitations/register',
        body: {
          token: 'secret',
          firstNames: 'Ana',
          lastNames: 'Paz',
          password: 'secret-pass',
          passwordConfirmation: 'secret-pass',
          termsVersion: 'v1',
        },
      },
      {
        method: 'POST',
        path: '/api/users/public/staff-invitations/verify-otp',
        body: { token: 'secret', code: '123456' },
      },
      {
        method: 'POST',
        path: '/api/users/public/staff-invitations/resend-otp',
        body: { token: 'secret' },
      },
    ]);
    // The page shows peek, registration and verification errors inline; resend stays generic.
    expect(http.skipsToast).toEqual([true, true, true, false]);
  });
});
