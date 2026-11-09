import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { provideSystemSettingsTesting } from '../../config/system-settings/system-settings.testing';
import { provideFakeI18n } from '../../i18n/i18n-testing';
import { NAVIGATION_BY_ROLE } from '../navigation/navigation';
import { SIDEBAR_COLLAPSED_KEY } from './sidebar-state.service';
import { SidebarComponent } from './sidebar.component';

@Component({ standalone: true, template: '' })
class PageStub {}

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const railLinks = (): HTMLAnchorElement[] =>
    Array.from(host().querySelectorAll<HTMLAnchorElement>('ul.group a.tpi-rail-item'));
  const linkTo = (href: string): HTMLAnchorElement =>
    railLinks().find(link => link.getAttribute('href') === href)!;
  const toggle = (): HTMLButtonElement => host().querySelector<HTMLButtonElement>('button.toggle')!;
  const confirmDialog = (): Element | null =>
    host().querySelector('generic-confirm-modal [role="alertdialog"]');

  beforeEach(() => {
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: 'admin/audit', component: PageStub },
          { path: 'admin/whitelist', component: PageStub },
          { path: 'platform', component: PageStub },
          { path: 'courses/:cohortId/progress/attempts', component: PageStub },
        ]),
        provideSystemSettingsTesting(),
        provideFakeI18n({
          'helpCenter.title': 'Centro de ayuda',
          'navbar.mainNav': 'Navegación principal',
          'navbar.items.courses': 'Cursos',
          'navbar.items.progress': 'Mi progreso',
          'navbar.sidebar.collapse': 'Contraer el menú',
          'navbar.sidebar.expand': 'Expandir el menú',
          'navbar.sidebar.terms': 'Términos y condiciones',
          'navbar.account.signOut': 'Cerrar sesión',
          'organization.platform.navigation.brand': 'Plataforma',
        }),
      ],
    });
    fixture = TestBed.createComponent(SidebarComponent);
  });

  afterEach(() => {
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    TestBed.resetTestingModule();
  });

  it('renders the primary and secondary items of the role, in the order of the menu', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.detectChanges();

    const { primary, secondary } = NAVIGATION_BY_ROLE.PROFESSOR;
    expect(railLinks().map(link => link.getAttribute('href'))).toEqual(
      [...primary, ...secondary].map(item => item.path),
    );
  });

  it('links to the scoped help center in the footer, for an organization session', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.componentRef.setInput('routePrefix', '/o/uba');
    fixture.detectChanges();

    const help = host().querySelector<HTMLAnchorElement>('.foot a.help');
    expect(help?.getAttribute('href')).toBe('/o/uba/help');
    expect(help?.textContent?.trim()).toBe('Centro de ayuda');
  });

  it('shows each label beside its icon, and only as a tooltip once collapsed', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.detectChanges();

    expect(linkTo('/courses').querySelector('.tpi-rail-label')?.textContent?.trim()).toBe('Cursos');
    expect(linkTo('/courses').getAttribute('aria-label')).toBeNull();
    expect(linkTo('/courses').getAttribute('data-tooltip')).toBeNull();
    expect(linkTo('/courses').querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

    toggle().click();
    fixture.detectChanges();

    expect(host().querySelector('nav.sidebar')?.classList).toContain('collapsed');
    expect(linkTo('/courses').getAttribute('aria-label')).toBe('Cursos');
    expect(linkTo('/courses').getAttribute('data-tooltip')).toBe('Cursos');
  });

  it('names the toggle by what it does and tells whether the menu is expanded', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();

    expect(host().querySelector('nav#shell-sidebar')).not.toBeNull();
    expect(toggle().getAttribute('aria-controls')).toBe('shell-sidebar');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().getAttribute('aria-label')).toBe('Contraer el menú');
    expect(toggle().getAttribute('data-tooltip')).toBeNull();

    toggle().click();
    fixture.detectChanges();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-label')).toBe('Expandir el menú');
    expect(toggle().getAttribute('data-tooltip')).toBe('Expandir el menú');
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');
  });

  it('links the terms entry of the footer to the terms page', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();

    const terms = host().querySelector<HTMLAnchorElement>('.foot a.terms');
    expect(terms?.getAttribute('href')).toBe('/terms');
    expect(terms?.textContent?.trim()).toBe('Términos y condiciones');
    expect(terms?.getAttribute('aria-label')).toBeNull();
  });

  it('keeps the terms entry inside the organization of the page', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.componentRef.setInput('routePrefix', '/o/uba');
    fixture.detectChanges();

    expect(host().querySelector<HTMLAnchorElement>('.foot a.terms')?.getAttribute('href')).toBe(
      '/o/uba/terms',
    );
  });

  it('asks before signing out from the footer and emits signOut only on confirm', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();
    let signedOut = 0;
    fixture.componentInstance.signOut.subscribe(() => signedOut++);

    host().querySelector<HTMLButtonElement>('.foot button.signout')!.click();
    fixture.detectChanges();

    expect(confirmDialog()).not.toBeNull();
    expect(signedOut).toBe(0);

    const buttons = Array.from(confirmDialog()!.querySelectorAll<HTMLButtonElement>('button'));
    buttons[buttons.length - 1].click();
    fixture.detectChanges();

    expect(signedOut).toBe(1);
    expect(confirmDialog()).toBeNull();
  });

  it('keeps the session when the sign-out confirmation is cancelled', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();
    let signedOut = 0;
    fixture.componentInstance.signOut.subscribe(() => signedOut++);

    host().querySelector<HTMLButtonElement>('.foot button.signout')!.click();
    fixture.detectChanges();
    confirmDialog()!.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();

    expect(signedOut).toBe(0);
    expect(confirmDialog()).toBeNull();
  });

  it('links the sections straight to the course on screen, and the rest as always', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.componentRef.setInput('courseId', 'c-9');
    fixture.componentRef.setInput('routePrefix', '/o/uba');
    fixture.detectChanges();

    const hrefs = railLinks().map(link => link.getAttribute('href'));
    expect(hrefs).toEqual([
      '/o/uba/dashboard',
      '/o/uba/courses',
      // Recursos is a global page: it picks the course on its own.
      '/o/uba/accounting',
      '/o/uba/courses/c-9/market',
      '/o/uba/courses/c-9/progress',
      '/o/uba/courses/c-9/community',
    ]);
  });

  it('lights the section of a course on its own item and not on the courses', async () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    await TestBed.inject(Router).navigateByUrl('/courses/c-1/progress/attempts');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(linkTo('/courses/progress').getAttribute('aria-current')).toBe('page');
    expect(linkTo('/courses').getAttribute('aria-current')).toBeNull();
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

  it('shows the organization name supplied by the active organization branding', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    fixture.componentRef.setInput('routePrefix', '/o/uba');
    fixture.componentRef.setInput('brandName', 'Universidad de Buenos Aires');
    fixture.detectChanges();

    expect(host().querySelector('.brand-text')?.textContent?.trim()).toBe(
      'Universidad de Buenos Aires',
    );
  });

  it('shows the product mark, named for screen readers, on platform routes', async () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    await TestBed.inject(Router).navigateByUrl('/platform');
    fixture.detectChanges();

    const brand = host().querySelector('a.brand');
    expect(brand?.getAttribute('aria-label')).toBe('Plataforma');
    expect(brand?.querySelector('img')?.getAttribute('src')).toBe('assets/favicon.svg');
    expect(brand?.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(host().querySelector<HTMLAnchorElement>('.foot a.terms')?.getAttribute('href')).toBe(
      '/platform/terms',
    );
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
      expect(textBrandLink?.textContent?.trim()).toBe('Plataforma');
    });
  });

  it('marks the group of the current screen and the overview only on its own screens', async () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    const current = (href: string): string | null => linkTo(href).getAttribute('aria-current');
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
