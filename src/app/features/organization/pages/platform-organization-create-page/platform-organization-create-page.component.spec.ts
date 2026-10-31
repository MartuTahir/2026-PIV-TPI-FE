import { By } from '@angular/platform-browser';
import { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';

import { GenericInput } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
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
  let fixture: ComponentFixture<PlatformOrganizationCreatePageComponent>;

  beforeEach(() => {
    create = vi.fn((_: CreatePlatformOrganizationRequest): Observable<PlatformOrganization> =>
      of(createdOrganization),
    );
    TestBed.configureTestingModule({
      imports: [PlatformOrganizationCreatePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: BreadcrumbService, useValue: { parent: (): null => null } },
        { provide: PlatformOrganizationsService, useValue: { create } },
      ],
    });
    fixture = TestBed.createComponent(PlatformOrganizationCreatePageComponent);
    fixture.detectChanges();
  });

  function fillForm(): void {
    field('slug').value.set(' engineering ');
    field('name').value.set(' Engineering ');
    field('initialAdminEmail').value.set(' admin@example.com ');
    fixture.componentInstance.allowedDomainDraft.set('');
    fixture.componentInstance.allowedEmailDomains.set([]);
    fixture.detectChanges();
  }

  function submitForm(): void {
    const form = (fixture.nativeElement as HTMLElement).querySelector('form');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('groups identity and access policy while keeping the required administrator email visible', () => {
    const columns = root().querySelector('.form-columns');
    const identity = columns?.querySelector('.identity-editor');
    const domains = columns?.querySelector('.domain-editor');
    const pair = identity?.querySelector('.identity-fields');
    const administrator = identity?.querySelector<HTMLInputElement>(
      'input[name="initialAdminEmail"]',
    );

    expect(columns).not.toBeNull();
    expect(domains).not.toBeNull();
    expect(pair?.querySelectorAll('generic-input')).toHaveLength(2);
    expect(pair?.querySelector('generic-input')?.getAttribute('name')).toBe('name');
    expect(pair?.querySelector('input[name="slug"]')).not.toBeNull();
    expect(administrator?.required).toBe(true);
    expect(administrator?.closest('generic-disclosure')).toBeNull();
    expect(administrator?.closest('[hidden]')).toBeNull();
    expect(
      root().querySelector('form > .form-actions generic-button[type="submit"]'),
    ).not.toBeNull();
  });

  it('keeps optional branding collapsed and preserves mounted draft inputs across toggles', () => {
    const disclosure = root().querySelector('generic-disclosure.brand-disclosure');
    const toggle = disclosure?.querySelector<HTMLButtonElement>('button[aria-expanded]');
    const input = disclosure?.querySelector<HTMLInputElement>('input[name="displayName"]');
    fixture.componentInstance.displayName.set('Draft brand');
    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    fixture.detectChanges();

    expect(disclosure).not.toBeNull();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    fixture.detectChanges();
    toggle?.click();
    fixture.detectChanges();
    toggle?.click();
    fixture.detectChanges();

    expect(disclosure?.querySelector('input[name="displayName"]')).toBe(input);
    expect(input?.value).toBe('Draft brand');
    expect(fixture.componentInstance.logoUrl()).toBe('https://cdn.example.com/logo.png');
    expect(create).not.toHaveBeenCalled();
  });

  it('reveals invalid branding without closing the editor when the input becomes valid', () => {
    const toggle = root().querySelector<HTMLButtonElement>(
      'generic-disclosure.brand-disclosure button[aria-expanded]',
    );
    fixture.componentInstance.logoUrl.set('javascript:alert(1)');
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');

    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(create).not.toHaveBeenCalled();
  });

  it('reopens and focuses invalid branding on submit after the section was manually closed', async () => {
    fillForm();
    fixture.componentInstance.logoUrl.set('javascript:alert(1)');
    fixture.detectChanges();
    const toggle = root().querySelector<HTMLButtonElement>(
      'generic-disclosure.brand-disclosure button[aria-expanded]',
    );
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');

    submitForm();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(root().querySelector('input[name="logoUrl"]'));
    expect(create).not.toHaveBeenCalled();

    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    submitForm();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(root().querySelector('input[name="logoUrl"]'));
    expect(create).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'uses the canonical page header and back link after creation: %s',
    created => {
      if (created) {
        fillForm();
        submitForm();
      }
      const root = fixture.nativeElement as HTMLElement;
      const page = root.querySelector('app-page');
      const back = page?.querySelector<HTMLAnchorElement>('app-back-link a');

      expect(page).not.toBeNull();
      expect(root.querySelector('main')).toBeNull();
      expect(page?.querySelectorAll('[role="heading"][aria-level="1"]')).toHaveLength(1);
      expect(page?.querySelector('generic-title')?.textContent).toContain('Alta de organización');
      expect(back?.getAttribute('href')).toBe('/platform');
      expect(back?.getAttribute('aria-label')).toBe('Volver a Organizaciones');
      expect(back?.querySelector('generic-icon')).not.toBeNull();
      expect(back?.hasAttribute('genericButton')).toBe(false);
    },
  );

  it('validates and creates the organization with its first administrator email', () => {
    fillForm();
    submitForm();

    expect(create).toHaveBeenCalledWith({
      slug: 'engineering',
      name: 'Engineering',
      initialAdminEmail: 'admin@example.com',
      allowedEmailDomains: [],
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Organización creada');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('admin@example.com');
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

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ese identificador o email ya está en uso.',
    );
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
    expect(field('slug').value()).toBe(' engineering ');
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

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Tu cuenta no tiene el permiso necesario.',
    );
  });

  it('does not send an invalid email and ties the validation message to the field', () => {
    field('slug').value.set('engineering');
    field('name').value.set('Engineering');
    field('initialAdminEmail').value.set('not-an-email');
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
    field('initialAdminEmail').value.set('admin@other.example');
    fixture.detectChanges();
    submitForm();

    expect(create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El email de la primera persona administradora debe usar uno de los dominios permitidos.',
    );
  });

  function field(name: string): GenericInput {
    const input = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput)
      .find(input => input.name() === name);
    if (!input) throw new Error('Missing form field: ' + name);
    return input;
  }

  it('lowercases the identifier while typing and sends it in lowercase', () => {
    fillForm();
    const slug = fixture.debugElement.query(By.css('generic-input[name="slug"]'));
    slug?.triggerEventHandler('valueChange', ' QUA ');
    fixture.detectChanges();
    submitForm();

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'qua' }));
  });

  it('validates the identifier with the backend rule and explains it', () => {
    fillForm();
    const slug = fixture.debugElement.query(By.css('generic-input[name="slug"]'));
    for (const invalid of ['ab', '-abc', 'a_bc', 'a'.repeat(41)]) {
      slug?.triggerEventHandler('valueChange', invalid);
      fixture.detectChanges();
      submitForm();
      expect(create).not.toHaveBeenCalled();
      expect(field('slug').error()).toContain('entre 3 y 40 caracteres');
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

    expect(field('slug').error()).toContain('entre 3 y 40 caracteres');
    expect(field('initialAdminEmail').error()).toBe('Ingresá un email válido.');
    expect(root().textContent).toContain('Revisá los campos marcados e intentá de nuevo.');
    field('slug').value.set('other');
    fixture.detectChanges();
    expect(field('slug').error()).toBe('');
  });

  it('warns right away when the administrator email is outside the allowed domains', () => {
    fillForm();
    fixture.componentInstance.allowedEmailDomains.set(['example.com']);
    field('initialAdminEmail').value.set('admin@other.example');
    fixture.detectChanges();

    expect(field('initialAdminEmail').error()).toContain(
      'debe usar uno de los dominios permitidos',
    );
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

  it('maps a 400 on logo_url to the logo field', async () => {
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
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ingresá una URL válida que empiece con https://.',
    );
    expect(
      root()
        .querySelector('generic-disclosure.brand-disclosure button[aria-expanded]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true');
    expect(root().querySelector('form > generic-callout')).not.toBeNull();
    expect(document.activeElement).toBe(root().querySelector('input[name="logoUrl"]'));
  });
});
