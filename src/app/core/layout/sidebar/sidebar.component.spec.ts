import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { provideSystemSettingsTesting } from '../../config/system-settings/system-settings.testing';
import { provideFakeI18n } from '../../i18n/i18n-testing';
import { NAVIGATION_BY_ROLE } from '../navigation/navigation';
import { SidebarComponent } from './sidebar.component';

@Component({ standalone: true, template: '' })
class PageStub {}

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const railLinks = (): HTMLAnchorElement[] =>
    Array.from(host().querySelectorAll<HTMLAnchorElement>('a.tpi-rail-item'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: 'admin/audit', component: PageStub },
          { path: 'admin/whitelist', component: PageStub },
        ]),
        provideSystemSettingsTesting(),
        provideFakeI18n({
          'navbar.mainNav': 'Navegación principal',
          'navbar.items.courses': 'Cursos',
          'navbar.items.wallet': 'Billetera',
        }),
      ],
    });
    fixture = TestBed.createComponent(SidebarComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders the primary and secondary items of the role', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.detectChanges();

    const { primary, secondary } = NAVIGATION_BY_ROLE.PROFESSOR;
    expect(railLinks()).toHaveLength(primary.length + secondary.length);
  });

  it('gives the wallet link a wallet icon and tooltip for students', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();

    const wallet = railLinks().find(link => link.getAttribute('href') === '/accounting');
    expect(wallet?.getAttribute('aria-label')).toBe('Billetera');
    expect(wallet?.getAttribute('data-tooltip')).toBe('Billetera');
    expect(wallet?.querySelector('use')?.getAttribute('href')).toBe('#nav-wallet');
  });

  it('gives every icon-only link an accessible name and a tooltip', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.detectChanges();

    const courses = railLinks().find(link => link.getAttribute('href') === '/courses');
    expect(courses?.getAttribute('aria-label')).toBe('Cursos');
    expect(courses?.getAttribute('data-tooltip')).toBe('Cursos');
    expect(courses?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('render_withLogoEnabled_showsOrganizationBrandLinkedToHome', () => {
    // GIVEN
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('nav')?.getAttribute('aria-label')).toBe('Navegación principal');
    const brandLink = host().querySelector('app-organization-brand a');
    expect(brandLink).not.toBeNull();
    expect(brandLink?.getAttribute('href')).toBe('/admin');
    expect(host().querySelector('a.brand')).toBeNull();
  });

  describe('with the organization logo disabled', () => {
    const initialLogoEnabled = environment.organizationLogoEnabled;

    // The flag is read when the component is created, so it is set before the outer beforeEach.
    beforeAll(() => {
      environment.organizationLogoEnabled = false;
    });

    afterAll(() => {
      environment.organizationLogoEnabled = initialLogoEnabled;
    });

    it('render_withLogoDisabled_showsTextBrandFallbackLinkedToHome', () => {
      // GIVEN
      fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);

      // WHEN
      fixture.detectChanges();

      // THEN
      expect(host().querySelector('nav')?.getAttribute('aria-label')).toBe('Navegación principal');
      expect(host().querySelector('app-organization-brand')).toBeNull();
      const textBrandLink = host().querySelector('a.brand');
      expect(textBrandLink).not.toBeNull();
      expect(textBrandLink?.getAttribute('href')).toBe('/admin');
      expect(textBrandLink?.textContent?.trim()).toBe('TUP');
    });
  });

  it('marks the group of the current screen and the overview only on its own screens', async () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    const current = (href: string): string | null =>
      host().querySelector(`a.tpi-rail-item[href="${href}"]`)!.getAttribute('aria-current');
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/audit');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(current('/admin/reports/builder')).toBe('page');
    expect(current('/admin')).toBeNull();
    expect(current('/admin/users')).toBeNull();

    await router.navigateByUrl('/admin/whitelist');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(current('/admin/users')).toBe('page');
    expect(current('/admin/reports/builder')).toBeNull();
  });
});
