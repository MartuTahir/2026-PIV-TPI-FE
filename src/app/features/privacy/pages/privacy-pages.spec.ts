import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { OrganizationContextService } from '../../../core/organization/organization-context.service';
import { ADMIN_ROUTES } from '../../admin/admin.routes';
import { PLATFORM_ROUTES } from '../../organization/platform.routes';
import { PRIVACY_ROUTES } from '../privacy.routes';

import { DataContactLinkComponent } from './data-contact-link/data-contact-link.component';
import { RequestFormComponent } from './request-form/request-form.component';

interface FormInternals {
  setType(value: string | undefined): void;
  patch(patch: Record<string, unknown>): void;
  draft(): { type: string; scopeDataKeys: readonly string[]; requesterType: string };
  usesScope(): boolean;
  needsReason(): boolean;
  needsValue(): boolean;
  alreadyOpen(): boolean;
  submit(): void;
  flow: { pending(): { destructive?: boolean; title: string } | null };
}

describe('RequestFormComponent', () => {
  let fixture: ComponentFixture<RequestFormComponent>;
  let form: FormInternals;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    fixture = TestBed.createComponent(RequestFormComponent);
    fixture.componentRef.setInput('terms', [
      { dataKey: 'users.profile', category: 'A', termDays: 0 },
    ]);
    fixture.detectChanges();
    form = fixture.componentInstance as unknown as FormInternals;
  });

  it('shows nothing but the type until one is chosen', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-checkbox')).toBeNull();
    form.setType('ACCESS');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-checkbox')).not.toBeNull();
  });

  it('applies the rules of each type: no scope in access, a reason for erasure, a value for rectification', () => {
    form.setType('ACCESS');
    expect([form.usesScope(), form.needsReason(), form.needsValue()]).toEqual([
      false,
      false,
      false,
    ]);
    form.setType('ERASURE');
    expect([form.usesScope(), form.needsReason(), form.needsValue()]).toEqual([true, true, false]);
    form.setType('RECTIFICATION');
    expect([form.usesScope(), form.needsReason(), form.needsValue()]).toEqual([false, false, true]);
  });

  it('drops the scope and an heir requester when the type no longer allows them', () => {
    form.setType('ERASURE');
    form.patch({ scopeDataKeys: ['users.profile'] });
    form.setType('ACCESS');
    form.patch({ requesterType: 'HEIR' });
    expect(form.draft().scopeDataKeys).toEqual([]);
    form.setType('ERASURE');
    expect(form.draft().requesterType).toBe('SELF');
  });

  it('does not open the confirmation until the form is complete', () => {
    form.setType('ERASURE');
    form.submit();
    expect(form.flow.pending()).toBeNull();
    form.patch({ reason: 'Me voy de la facultad', acknowledged: true });
    form.submit();
    expect(form.flow.pending()?.destructive).toBe(true);
  });

  it('refuses a second open request of the same type', () => {
    fixture.componentRef.setInput('openTypes', new Set(['ERASURE']));
    form.setType('ERASURE');
    form.patch({ reason: 'Me voy de la facultad', acknowledged: true });
    expect(form.alreadyOpen()).toBe(true);
    form.submit();
    expect(form.flow.pending()).toBeNull();
  });
});

describe('DataContactLinkComponent', () => {
  let http: HttpTestingController;
  const slug = signal<string | null>(null);

  beforeEach(() => {
    slug.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n({ 'privacy.footer.label': 'Tus datos personales:' }),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: OrganizationContextService, useValue: { slug } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('renders nothing while the organization is unknown', () => {
    const fixture = TestBed.createComponent(DataContactLinkComponent);
    fixture.detectChanges();
    http.expectNone(r => r.url.includes('retention-terms'));
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('links to the data contact of the organization, with no session', async () => {
    slug.set('utn-frc');
    const fixture = TestBed.createComponent(DataContactLinkComponent);
    fixture.detectChanges();
    http.expectOne('/api/users/public/organizations/utn-frc/retention-terms').flush({
      organization_slug: 'utn-frc',
      profile: { data_contact: 'datos@frc.utn.edu.ar' },
      terms: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('a');
    expect(link?.getAttribute('href')).toBe('mailto:datos@frc.utn.edu.ar');
  });

  it('shows a contact that is not an e-mail as plain text, never as a broken link', async () => {
    slug.set('utn-frc');
    const fixture = TestBed.createComponent(DataContactLinkComponent);
    fixture.detectChanges();
    http.expectOne('/api/users/public/organizations/utn-frc/retention-terms').flush({
      organization_slug: 'utn-frc',
      profile: { data_contact: 'Mesa de entradas, planta baja' },
      terms: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toContain('Mesa de entradas, planta baja');
  });
});

describe('privacy routes', () => {
  it('guards the consoles and the intake with their capabilities', () => {
    const guards = (route: { canMatch?: unknown[] } | undefined): number =>
      route?.canMatch?.length ?? 0;
    expect(
      guards(ADMIN_ROUTES.flatMap(r => r.children ?? []).find(r => r.path === 'privacy')),
    ).toBe(1);
    expect(guards(PRIVACY_ROUTES.find(r => r.path === 'intake'))).toBe(1);
  });

  it('serves the same console page for both scopes, told apart by the route data', () => {
    const admin = ADMIN_ROUTES.flatMap(r => r.children ?? []).find(r => r.path === 'privacy');
    expect(admin?.data?.['privacyScope']).toBe('admin');
    const collect = (routes: typeof PLATFORM_ROUTES): typeof PLATFORM_ROUTES =>
      routes.flatMap(r => [r, ...collect(r.children ?? [])]);
    const platform = collect(PLATFORM_ROUTES).find(r => r.path === 'privacy');
    expect(platform?.data?.['privacyScope']).toBe('platform');
    expect(platform?.canMatch?.length).toBe(1);
  });
});
