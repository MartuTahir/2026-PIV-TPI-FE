import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
        provideFakeI18n({
          'navbar.mainNav': 'Navegación principal',
          'navbar.items.courses': 'Cursos',
        }),
      ],
    });
    fixture = TestBed.createComponent(SidebarComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders the primary and secondary items of the role', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();

    const { primary, secondary } = NAVIGATION_BY_ROLE.STUDENT;
    expect(railLinks()).toHaveLength(primary.length + secondary.length);
  });

  it('gives every icon-only link an accessible name and a tooltip', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.PROFESSOR);
    fixture.detectChanges();

    const courses = railLinks().find(link => link.getAttribute('href') === '/courses');
    expect(courses?.getAttribute('aria-label')).toBe('Cursos');
    expect(courses?.getAttribute('data-tooltip')).toBe('Cursos');
    expect(courses?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('labels the landmark and links the brand to the role home', () => {
    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    fixture.detectChanges();

    expect(host().querySelector('nav')?.getAttribute('aria-label')).toBe('Navegación principal');
    expect(host().querySelector('a.brand')?.getAttribute('href')).toBe('/admin');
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
    expect(current('/admin/admins')).toBeNull();

    await router.navigateByUrl('/admin/whitelist');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(current('/admin/admins')).toBe('page');
    expect(current('/admin/reports/builder')).toBeNull();
  });

  it('packs the rail only for a navigation that asks for it', () => {
    const nav = (): HTMLElement => host().querySelector('nav.sidebar')!;

    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.ADMIN);
    fixture.detectChanges();
    expect(nav().classList.contains('dense')).toBe(true);

    fixture.componentRef.setInput('navigation', NAVIGATION_BY_ROLE.STUDENT);
    fixture.detectChanges();
    expect(nav().classList.contains('dense')).toBe(false);
  });
});
