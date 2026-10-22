import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../core/services/toast.service';
import { WhitelistRequestPageComponent } from './whitelist-request-page.component';

describe('WhitelistRequestPageComponent', () => {
  let fixture: ComponentFixture<WhitelistRequestPageComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WhitelistRequestPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
        { provide: AuthService, useValue: { clearLocalSession: () => undefined } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WhitelistRequestPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function fill(email: string, reason: string): void {
    const [emailInput, reasonInput] = fixture.debugElement.queryAll(
      By.css('generic-input, generic-textarea'),
    );
    emailInput.triggerEventHandler('valueChange', email);
    reasonInput.triggerEventHandler('valueChange', reason);
    fixture.detectChanges();
  }

  function submit(): void {
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    button?.click();
    fixture.detectChanges();
  }

  it('goes back without sending anything when the user cancels', () => {
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    fill('ana@utn.edu.ar', 'cátedra');

    const cancel = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find(button => button.textContent?.trim() === 'Cancelar');
    cancel?.click();

    expect(back).toHaveBeenCalledTimes(1);
    http.expectNone('/api/users/whitelist/requests');
  });

  it('says the email is already registered', () => {
    fill('ana@utn.edu.ar', 'cátedra');
    submit();
    http.expectOne('/api/users/whitelist/requests').flush(
      {
        type: 'https://tpi.utn.frc/errors/already-registered',
        title: 'Already registered',
        status: 409,
        detail: 'An account with that email is already registered.',
        instance: '/api/users/whitelist/requests',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector(
      'generic-callout[tone="danger"]',
    );
    expect(dialog?.textContent).toContain('Ese correo ya está registrado.');
    expect(dialog?.textContent).toContain('No se pudo enviar la solicitud');
  });

  it('names the other role and points to user administration', () => {
    fill('ana@utn.edu.ar', 'cátedra');
    submit();
    http.expectOne('/api/users/whitelist/requests').flush(
      {
        type: 'https://tpi.utn.frc/errors/already-registered-other-role',
        title: 'Already registered',
        status: 409,
        detail: 'An account with that email is already registered with another role.',
        instance: '/api/users/whitelist/requests',
        current_role: 'GESTOR',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector(
      'generic-callout[tone="danger"]',
    );
    expect(dialog?.textContent).toContain(
      'Ese correo ya está registrado como Gestor. Si querés que tenga otro rol, podés manejarlo desde el panel de administración de usuarios.',
    );
  });
});
