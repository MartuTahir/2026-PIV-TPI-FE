import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { API } from '../../../../core/config/api.config';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { UserCreatePageComponent } from './user-create-page.component';

interface CreatePageInternals {
  roleOptions(): { value: string; label: string }[];
  role(): string;
  form: { controls: { email: { setValue(value: string): void } } };
  setRole(value: string): void;
  submit(): void;
}

describe('UserCreatePageComponent', () => {
  let fixture: ComponentFixture<UserCreatePageComponent>;
  let http: HttpTestingController;
  let canCreateUsers: boolean;

  function internals(): CreatePageInternals {
    return fixture.componentInstance as unknown as CreatePageInternals;
  }

  function setup(): void {
    TestBed.configureTestingModule({
      imports: [UserCreatePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => canCreateUsers || capability !== 'createUsers',
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserCreatePageComponent);
    fixture.componentRef.setInput('embedded', true);
    fixture.detectChanges();
  }

  beforeEach(() => {
    canCreateUsers = true;
  });

  it('offers every role to an ADMIN', () => {
    setup();
    expect(
      internals()
        .roleOptions()
        .map(option => option.value),
    ).toEqual(['ADMIN', 'GESTOR', 'PROFESSOR']);
    expect(internals().role()).toBe('ADMIN');
  });

  it('offers only GESTOR and PROFESSOR to a GESTOR', () => {
    canCreateUsers = false;
    setup();
    expect(
      internals()
        .roleOptions()
        .map(option => option.value),
    ).toEqual(['GESTOR', 'PROFESSOR']);
    expect(internals().role()).toBe('GESTOR');
  });

  it('ignores a role the user may not assign', () => {
    canCreateUsers = false;
    setup();
    internals().setRole('ADMIN');
    expect(internals().role()).toBe('GESTOR');
  });

  it('invites a PROFESSOR with only the email', () => {
    canCreateUsers = false;
    setup();
    internals().setRole('PROFESSOR');
    internals().form.controls.email.setValue('ana@frc.utn.edu.ar');
    internals().submit();
    const request = http.expectOne(API.whitelist);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'ana@frc.utn.edu.ar', role: 'PROFESSOR' });
    request.flush({ id: 'entry-1' });
    http.verify();
  });

  it('keeps creating an ADMIN account directly', () => {
    setup();
    const form = internals().form as unknown as {
      controls: Record<string, { setValue(value: string): void }>;
    };
    form.controls['firstNames'].setValue('Ana');
    form.controls['lastNames'].setValue('Paz');
    form.controls['email'].setValue('ana@frc.utn.edu.ar');
    form.controls['password'].setValue('Temporal-1');
    internals().submit();
    http.expectNone(API.whitelist);
    expect(http.match(() => true).length).toBe(1);
  });
});
