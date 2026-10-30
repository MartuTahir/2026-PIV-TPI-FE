import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

import { RouteTabsComponent } from './route-tabs.component';

@Component({ template: '' })
class DummyComponent {}

describe('RouteTabsComponent', () => {
  const tabs: GenericNavTabItem[] = [
    { id: 'tab-overview', label: 'Resumen', href: '/overview' },
    { id: 'tab-users', label: 'Usuarios', href: '/users', count: 42 },
    { id: 'tab-settings', label: 'Ajustes', href: '/settings' },
  ];

  async function createComponent(
    inputs: Partial<{
      items: GenericNavTabItem[];
      navLabel: string;
      align: 'start' | 'center';
      activeId: string;
      queryParams: Record<string, string> | null;
    }> = {},
  ): Promise<{ fixture: ComponentFixture<RouteTabsComponent>; host: HTMLElement }> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RouteTabsComponent],
      providers: [
        provideRouter([
          { path: 'overview', component: DummyComponent },
          { path: 'users', component: DummyComponent },
          { path: 'users/detail', component: DummyComponent },
          { path: 'settings', component: DummyComponent },
        ]),
      ],
    });

    const fixture = TestBed.createComponent(RouteTabsComponent);
    fixture.componentRef.setInput('navLabel', inputs.navLabel ?? 'Secciones');
    fixture.componentRef.setInput('items', inputs.items ?? tabs);
    if (inputs.align) fixture.componentRef.setInput('align', inputs.align);
    if (inputs.activeId !== undefined) fixture.componentRef.setInput('activeId', inputs.activeId);
    if (inputs.queryParams !== undefined)
      fixture.componentRef.setInput('queryParams', inputs.queryParams);

    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('renders nothing when there are fewer than two tabs', async () => {
    const { host: emptyHost } = await createComponent({ items: [] });
    expect(emptyHost.querySelector('generic-nav-tabs')).toBeNull();
    expect(emptyHost.querySelectorAll('a')).toHaveLength(0);

    const { host: singleHost } = await createComponent({
      items: [{ id: 'single', label: 'Solo uno', href: '/single' }],
    });
    expect(singleHost.querySelector('generic-nav-tabs')).toBeNull();
    expect(singleHost.querySelectorAll('a')).toHaveLength(0);
  });

  it('renders tabs with labels and counts when there are at least two tabs', async () => {
    const { host } = await createComponent();

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links).toHaveLength(3);
    expect(links[0].textContent?.trim()).toBe('Resumen');
    expect(links[1].textContent?.replace(/\s+/g, ' ').trim()).toBe('Usuarios 42');
    expect(links[1].querySelector('.tpi-count')?.textContent?.trim()).toBe('42');
    expect(links[2].textContent?.trim()).toBe('Ajustes');
  });

  it('marks the active tab with aria-current="page" using activeId', async () => {
    const { host } = await createComponent({ activeId: 'tab-users' });

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[2].getAttribute('aria-current')).toBeNull();
    expect(links[2].hasAttribute('aria-current')).toBe(false);
  });

  it('marks the active tab with aria-current="page" based on current route when activeId is omitted', async () => {
    const { fixture, host } = await createComponent();
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/users');
    fixture.detectChanges();
    await fixture.whenStable();

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[2].getAttribute('aria-current')).toBeNull();
  });

  it('keeps the organization in the links and marks the active tab under /o/:slug', async () => {
    const { fixture, host } = await createComponent();
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: 'o/:slug/users', component: DummyComponent }]);

    await router.navigateByUrl('/o/tup/users');
    fixture.detectChanges();
    await fixture.whenStable();

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links[1].getAttribute('href')).toBe('/o/tup/users');
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[0].getAttribute('aria-current')).toBeNull();
  });

  it('marks the child tab, not its parent, on a nested route', async () => {
    const { fixture, host } = await createComponent({
      items: [
        { id: 'tab-parent', label: 'Resumen', href: '/users' },
        { id: 'tab-child', label: 'Detalle', href: '/users/detail' },
      ],
    });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/users/detail');
    fixture.detectChanges();
    await fixture.whenStable();

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    expect(links[1].getAttribute('aria-current')).toBe('page');
  });

  it('forwards navLabel and align to generic-nav-tabs', async () => {
    const { host } = await createComponent({
      navLabel: 'Navegación principal',
      align: 'center',
    });

    const nav = host.querySelector('nav.tpi-tabs');
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute('aria-label')).toBe('Navegación principal');
    expect(nav?.classList.contains('tpi-tabs-center')).toBe(true);
  });

  it('forwards queryParams to the router links', async () => {
    const { host } = await createComponent({
      queryParams: { tab: 'details', view: 'grid' },
    });

    const links = host.querySelectorAll<HTMLAnchorElement>('a.tpi-tab');
    expect(links[0].getAttribute('href')).toBe('/overview?tab=details&view=grid');
  });
});
