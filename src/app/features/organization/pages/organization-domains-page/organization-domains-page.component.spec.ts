import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { OrganizationDomainsService } from '../../data-access/organization-domains.service';
import { OrganizationDomainsPageComponent } from './organization-domains-page.component';

describe('OrganizationDomainsPageComponent', () => {
  let fixture: ComponentFixture<OrganizationDomainsPageComponent>;
  const resource = {
    value: signal<{ organizationId: string; allowedEmailDomains: readonly string[] } | undefined>(
      undefined,
    ),
    error: signal<unknown>(null),
    hasValue: signal(false),
    reload: vi.fn(),
  };
  const canRead = signal(true);
  const canWrite = signal(false);
  const scope = signal('tpi:o:org-a:u:ana:');
  const previewImpact = vi.fn(() =>
    of({
      accountsTotal: 12,
      accountsOutside: 2,
      domainsInUseElsewhere: { 'frc.utn.edu.ar': 3 },
    }),
  );
  const updateDomains = vi.fn(() => of(undefined));

  beforeEach(() => {
    resource.value.set(undefined);
    resource.error.set(null);
    resource.hasValue.set(false);
    resource.reload.mockClear();
    canRead.set(true);
    canWrite.set(false);
    scope.set('tpi:o:org-a:u:ana:');
    previewImpact.mockClear();
    updateDomains.mockClear();
    previewImpact.mockImplementation(() =>
      of({
        accountsTotal: 12,
        accountsOutside: 2,
        domainsInUseElsewhere: { 'frc.utn.edu.ar': 3 },
      }),
    );
    updateDomains.mockImplementation(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [OrganizationDomainsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: OrganizationScopedStorageService, useValue: { scope: scope.asReadonly() } },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'readOrganizationEmailDomains'
                ? canRead()
                : capability === 'manageOrganizationEmailDomains' && canWrite(),
          },
        },
        {
          provide: OrganizationDomainsService,
          useValue: {
            currentOrganization: vi.fn(() => resource),
            previewCurrentOrganization: previewImpact,
            updateCurrentOrganization: updateDomains,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(OrganizationDomainsPageComponent);
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function removeDomainChip(): void {
    const remove = root().querySelector<HTMLElement>('app-allowed-domain-list generic-button');
    remove?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
  }

  function clickByText(parent: ParentNode, selector: string, text: string): void {
    const control = Array.from(parent.querySelectorAll<HTMLElement>(selector)).find(element =>
      element.textContent?.includes(text),
    );
    control?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
  }

  it('keeps the domain policy read-only without the settings write grant (backoffice.settings.write)', () => {
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: ['frc.utn.edu.ar'] });
    resource.hasValue.set(true);
    fixture.detectChanges();

    expect(root().textContent).toContain('Dominios de email permitidos');
    expect(root().textContent).toContain('frc.utn.edu.ar');
    expect(root().querySelector('generic-textarea')).toBeNull();
    expect(root().querySelector('app-allowed-domain-list generic-button')).toBeNull();
  });

  it('previews affected accounts, shows only other-organization counts, then confirms save', () => {
    canWrite.set(true);
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: [] });
    resource.hasValue.set(true);
    fixture.detectChanges();

    fixture.componentInstance.domainInput.set('FRC.UTN.EDU.AR');
    fixture.detectChanges();
    clickByText(root(), 'generic-button', 'Agregar');
    expect(root().textContent).toContain('frc.utn.edu.ar');

    clickByText(root(), 'generic-button', 'Ver impacto');
    expect(previewImpact).toHaveBeenCalledWith(['frc.utn.edu.ar']);
    expect(root().textContent).toContain('Cuentas activas que quedarían fuera: 2');
    expect(root().textContent).toContain('Otras organizaciones permiten también frc.utn.edu.ar: 3');

    clickByText(root(), 'generic-button', 'Guardar cambios');
    const dialog = root().querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('2 cuentas activas usan emails que quedarían fuera');
    expect(dialog?.textContent).toContain('Confirmar y guardar');
    expect(updateDomains).not.toHaveBeenCalled();

    clickByText(root(), 'generic-confirm-modal button', 'Confirmar y guardar');
    expect(updateDomains).toHaveBeenCalledWith(['frc.utn.edu.ar']);
    expect(resource.reload).toHaveBeenCalledOnce();
  });

  it('shows client validation beside the domain field and preserves the input', () => {
    canWrite.set(true);
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: [] });
    resource.hasValue.set(true);
    fixture.detectChanges();

    fixture.componentInstance.domainInput.set('https://invalid.example');
    fixture.detectChanges();
    clickByText(root(), 'generic-button', 'Agregar');

    expect(root().textContent).toContain('Ingresá dominios válidos');
    expect(fixture.componentInstance.domainInput()).toBe('https://invalid.example');
  });

  it('maps server field errors back to the domain input', () => {
    canWrite.set(true);
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: [] });
    resource.hasValue.set(true);
    previewImpact.mockReturnValue(
      of({
        accountsTotal: 12,
        accountsOutside: 0,
        domainsInUseElsewhere: { 'frc.utn.edu.ar': 0 },
      }),
    );
    updateDomains.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { errors: [{ field: 'domains[0]', code: 'VALIDATION_INVALID_FORMAT' }] },
          }),
      ),
    );
    fixture.detectChanges();

    fixture.componentInstance.domainInput.set('example.edu');
    fixture.detectChanges();
    clickByText(root(), 'generic-button', 'Agregar');
    clickByText(root(), 'generic-button', 'Ver impacto');
    clickByText(root(), 'generic-button', 'Guardar cambios');

    expect(root().textContent).toContain('Ingresá dominios válidos');
  });

  it('explains unrestricted policies and offers retry after a read error', () => {
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: [] });
    resource.hasValue.set(true);
    fixture.detectChanges();
    expect(root().textContent).toContain('Se aceptan emails de cualquier dominio.');

    resource.error.set(new Error('network'));
    fixture.detectChanges();
    clickByText(root(), 'generic-button', 'Reintentar');
    expect(root().textContent).toContain('No pudimos cargar los dominios permitidos');
    expect(resource.reload).toHaveBeenCalledOnce();
  });

  it('saves an empty list: removing every domain lifts the restriction', () => {
    canWrite.set(true);
    resource.value.set({ organizationId: 'org-1', allowedEmailDomains: ['frc.utn.edu.ar'] });
    resource.hasValue.set(true);
    previewImpact.mockReturnValue(
      of({ accountsTotal: 12, accountsOutside: 0, domainsInUseElsewhere: { 'frc.utn.edu.ar': 0 } }),
    );
    fixture.detectChanges();

    removeDomainChip();
    expect(root().textContent).toContain('No hay restricción por dominio');

    clickByText(root(), 'generic-button', 'Ver impacto');
    expect(previewImpact).toHaveBeenCalledWith([]);
    clickByText(root(), 'generic-button', 'Guardar cambios');

    expect(updateDomains).toHaveBeenCalledWith([]);
  });

  it('does not show the draft of organization A after the scope changes to B', () => {
    canWrite.set(true);
    resource.value.set({ organizationId: 'org-a', allowedEmailDomains: ['a.edu'] });
    resource.hasValue.set(true);
    fixture.detectChanges();

    fixture.componentInstance.domainInput.set('typed-for-a.edu');
    removeDomainChip();
    clickByText(root(), 'generic-button', 'Ver impacto');
    fixture.detectChanges();
    expect(fixture.componentInstance.impact()).not.toBeNull();

    resource.value.set({ organizationId: 'org-b', allowedEmailDomains: ['b.edu'] });
    scope.set('tpi:o:org-b:u:ana:');
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();

    expect(fixture.componentInstance.domainInput()).toBe('');
    expect(fixture.componentInstance.domainDraft()).toBeNull();
    expect(fixture.componentInstance.impact()).toBeNull();
    expect(root().textContent).toContain('b.edu');
    expect(root().textContent).not.toContain('typed-for-a.edu');
  });
});
