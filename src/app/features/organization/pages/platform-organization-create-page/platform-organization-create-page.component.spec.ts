import { By } from '@angular/platform-browser';
import { ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';

import { GenericInput } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  CreatePlatformOrganizationRequest,
  PlatformOrganization,
} from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';
import { PlatformOrganizationCreatePageComponent } from './platform-organization-create-page.component';

const createdOrganization: PlatformOrganization = {
  id: 'org-1',
  slug: 'engineering',
  name: 'Engineering',
  status: 'ACTIVE',
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
  initialAdminInvitationId: 'inv-1',
  initialAdminInvitation: {
    id: 'inv-1',
    email: 'admin@example.com',
    role: 'ADMIN',
    state: 'ISSUED',
    expiresAt: '2026-10-08T00:00:00Z',
  },
  allowedEmailDomains: ['example.com'],
};

describe('PlatformOrganizationCreatePageComponent', () => {
  let create: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.spyOn>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  let fixture: ComponentFixture<PlatformOrganizationCreatePageComponent>;

  beforeEach(() => {
    toast.success.mockClear();
    toast.error.mockClear();
    create = vi.fn((_: CreatePlatformOrganizationRequest): Observable<PlatformOrganization> =>
      of(createdOrganization),
    );
    TestBed.configureTestingModule({
      imports: [PlatformOrganizationCreatePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        { provide: PlatformOrganizationsService, useValue: { create } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PlatformOrganizationCreatePageComponent);
    fixture.detectChanges();
  });

  function fillForm(): void {
    const fields = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput);
    fields[0]?.value.set(' engineering ');
    fields[1]?.value.set(' Engineering ');
    fields[2]?.value.set(' admin@example.com ');
    fixture.componentInstance.allowedDomainDraft.set('');
    fixture.componentInstance.allowedEmailDomains.set([]);
    fixture.detectChanges();
  }

  function submitForm(): void {
    const form = (fixture.nativeElement as HTMLElement).querySelector('form');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('validates and creates the organization with its first administrator email', () => {
    fillForm();
    submitForm();

    expect(create).toHaveBeenCalledWith({
      slug: 'engineering',
      name: 'Engineering',
      initialAdminEmail: 'admin@example.com',
      allowedEmailDomains: [],
    });
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('quedó registrada'));
    expect(navigate).toHaveBeenCalledWith(['/platform']);
    expect(localStorage.getItem('tpi.invitation.token')).toBeNull();
  });

  it('keeps the form and explains a duplicate slug or email conflict', () => {
    create.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: '/errors/conflict',
              title: 'Conflict',
              status: 409,
              detail: 'duplicate organization or email',
              instance: '/api/users/platform/organizations',
              requestId: 'request-1',
            },
            null,
          ),
      ),
    );
    fillForm();
    submitForm();

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Ese identificador o email ya está en uso.'),
    );
    expect(navigate).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
    const fields = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput);
    expect(fields[0]?.value()).toBe(' engineering ');
  });

  it('shows a permission message when the create action returns 403', () => {
    create.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: '/errors/access-denied',
              title: 'Forbidden',
              status: 403,
              detail: 'denied',
              instance: '/api/users/platform/organizations',
              requestId: 'request-1',
            },
            'access-denied',
          ),
      ),
    );
    fillForm();
    submitForm();

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Tu cuenta no tiene el permiso necesario.'),
    );
  });

  it('does not send an invalid email and ties the validation message to the field', () => {
    const fields = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput);
    fields[0]?.value.set('engineering');
    fields[1]?.value.set('Engineering');
    fields[2]?.value.set('not-an-email');
    fixture.detectChanges();
    submitForm();

    expect(create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ingresá un email válido.',
    );
  });

  it('normalizes allowed domains added as individual list items', () => {
    fillForm();
    const addDomain = (): void => {
      Array.from(root().querySelectorAll('generic-button'))
        .find(button => button.textContent?.includes('Agregar dominio'))
        ?.dispatchEvent(new Event('click', { bubbles: true }));
      fixture.detectChanges();
    };
    fixture.componentInstance.allowedDomainDraft.set(' FRC.UTN.EDU.AR ');
    addDomain();
    fixture.componentInstance.allowedDomainDraft.set('engineering.example');
    addDomain();
    fixture.componentInstance.initialAdminEmail.set('admin@frc.utn.edu.ar');

    expect(root().textContent).toContain('frc.utn.edu.ar');
    expect(root().textContent).toContain('engineering.example');
    expect(fixture.componentInstance.allowedEmailDomains()).toEqual([
      'frc.utn.edu.ar',
      'engineering.example',
    ]);

    submitForm();

    expect(create).toHaveBeenCalledWith({
      slug: 'engineering',
      name: 'Engineering',
      initialAdminEmail: 'admin@frc.utn.edu.ar',
      allowedEmailDomains: ['frc.utn.edu.ar', 'engineering.example'],
    });
  });

  it('rejects malformed and duplicate domain items', () => {
    fillForm();
    const addDomain = (): void => {
      Array.from(root().querySelectorAll('generic-button'))
        .find(button => button.textContent?.includes('Agregar dominio'))
        ?.dispatchEvent(new Event('click', { bubbles: true }));
      fixture.detectChanges();
    };
    fixture.componentInstance.allowedDomainDraft.set('*.example.edu');
    addDomain();

    expect(root().textContent).toContain(
      'Ingresá un dominio DNS válido sin @, por ejemplo frc.utn.edu.ar.',
    );
    fixture.componentInstance.allowedDomainDraft.set('example.edu');
    addDomain();
    fixture.componentInstance.allowedDomainDraft.set('EXAMPLE.EDU');
    addDomain();
    submitForm();

    expect(create).not.toHaveBeenCalled();
    expect(root().textContent).toContain('Ese dominio ya está en la lista.');
  });

  it('removes a domain chip before creation', () => {
    fillForm();
    fixture.componentInstance.allowedEmailDomains.set(['frc.utn.edu.ar']);
    fixture.detectChanges();
    const remove = root().querySelector('app-allowed-domain-list generic-button');
    expect(remove?.textContent?.trim()).toBe('');
    expect(remove?.getAttribute('title')).toContain('Quitar');
    expect(remove?.querySelector('button')?.getAttribute('aria-label')).toContain('Quitar');
    remove?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.allowedEmailDomains()).toEqual([]);
    submitForm();

    expect(create).toHaveBeenCalledWith({
      slug: 'engineering',
      name: 'Engineering',
      initialAdminEmail: 'admin@example.com',
      allowedEmailDomains: [],
    });
  });

  it('requires the first administrator email to match an allowed domain', () => {
    fillForm();
    fixture.componentInstance.allowedEmailDomains.set(['example.com']);
    const fields = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput);
    fields[2]?.value.set('admin@other.example');
    fixture.detectChanges();
    submitForm();

    expect(create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El email de la primera persona administradora debe usar uno de los dominios permitidos.',
    );
  });

  function fieldInputs(): GenericInput[] {
    return fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput);
  }

  it('lowercases the identifier while typing and sends it in lowercase', () => {
    fillForm();
    const slug = fixture.debugElement.queryAll(By.directive(GenericInput))[0];
    slug?.triggerEventHandler('valueChange', ' QUA ');
    fixture.detectChanges();
    submitForm();

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'qua' }));
  });

  it('validates the identifier with the backend rule and explains it', () => {
    fillForm();
    const slug = fixture.debugElement.queryAll(By.directive(GenericInput))[0];
    for (const invalid of ['ab', '-abc', 'a_bc', 'a'.repeat(41)]) {
      slug?.triggerEventHandler('valueChange', invalid);
      fixture.detectChanges();
      submitForm();
      expect(create).not.toHaveBeenCalled();
      expect(fieldInputs()[0]?.error()).toContain('entre 3 y 40 caracteres');
    }
  });

  it('maps a 400 errors[] item to its field instead of a generic message', () => {
    create.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: '/errors/validation',
              title: 'Invalid request',
              status: 400,
              detail: 'slug: must match',
              instance: '/api/users/platform/organizations',
              requestId: 'request-2',
              errors: [
                { field: 'slug', code: 'VALIDATION_INVALID_FORMAT', params: {} },
                { field: 'initial_admin_email', code: 'VALIDATION_INVALID_FORMAT', params: {} },
              ],
            },
            null,
          ),
      ),
    );
    fillForm();
    submitForm();

    expect(fieldInputs()[0]?.error()).toContain('entre 3 y 40 caracteres');
    expect(fieldInputs()[2]?.error()).toBe('Ingresá un email válido.');
    expect(toast.error).toHaveBeenCalledWith('Revisá los campos marcados e intentá de nuevo.');
    fixture.debugElement
      .queryAll(By.directive(GenericInput))[0]
      ?.triggerEventHandler('valueChange', 'other');
    fixture.detectChanges();
    expect(fieldInputs()[0]?.error()).toBe('');
  });

  it('warns once the administrator email field is left outside the allowed domains', () => {
    fillForm();
    fixture.componentInstance.allowedEmailDomains.set(['example.com']);
    fieldInputs()[2]?.value.set('admin@other.example');
    fixture.debugElement
      .queryAll(By.directive(GenericInput))[2]
      ?.triggerEventHandler('focusout', {});
    fixture.detectChanges();

    expect(fieldInputs()[2]?.error()).toContain('debe usar uno de los dominios permitidos');
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('sends the optional display name and logo and previews them', () => {
    fillForm();
    fixture.componentInstance.displayName.set(' Ingeniería ');
    fixture.componentInstance.logoUrl.set(' https://cdn.example.com/logo.png ');
    fixture.detectChanges();

    const preview = (fixture.nativeElement as HTMLElement).querySelector(
      'app-organization-brand-preview',
    );
    expect(preview?.textContent).toContain('Ingeniería');
    expect(preview?.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/logo.png',
    );

    submitForm();

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        displayName: 'Ingeniería',
        logoUrl: 'https://cdn.example.com/logo.png',
      }),
    );
  });

  it('omits branding when empty and falls back to the name in the preview', () => {
    fillForm();
    const preview = (fixture.nativeElement as HTMLElement).querySelector(
      'app-organization-brand-preview',
    );
    expect(preview?.textContent).toContain('Engineering');
    expect(preview?.querySelector('img')).toBeNull();

    submitForm();

    const request = create.mock.calls[0][0] as CreatePlatformOrganizationRequest;
    expect(request.displayName).toBeUndefined();
    expect(request.logoUrl).toBeUndefined();
  });

  it('blocks a non-https logo URL with a field error and does not preview it', () => {
    fillForm();
    fixture.componentInstance.logoUrl.set('http://cdn.example.com/logo.png');
    fixture.detectChanges();
    submitForm();

    expect(create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ingresá una URL válida que empiece con https://.',
    );
    expect((fixture.nativeElement as HTMLElement).querySelector('.organization-logo')).toBeNull();
  });

  it('maps a 400 on logo_url to the logo field', () => {
    create.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: '/errors/validation',
              title: 'Validation',
              status: 400,
              detail: 'invalid',
              instance: '/api/users/platform/organizations',
              requestId: 'request-2',
              errors: [{ field: 'logo_url', code: 'VALIDATION_INVALID_FORMAT' }],
            } as never,
            null,
          ),
      ),
    );
    fillForm();
    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    submitForm();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ingresá una URL válida que empiece con https://.',
    );
  });
});
