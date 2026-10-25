import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Params, UrlTree, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { BreadcrumbService, PageCrumb } from '../breadcrumb/breadcrumb.service';
import { PageComponent } from './page.component';
import { PAGE_TABS, PageTabsView } from './page-tabs';

@Component({
  imports: [PageComponent],
  template: `
    <app-page
      [title]="title()"
      [subtitle]="subtitle()"
      [backLink]="backLink()"
      [backLabel]="backLabel()"
      [backQueryParams]="backQueryParams()"
    >
      <div actions><button type="button" class="test-action">Crear</button></div>
      <p class="test-body">Contenido principal</p>
    </app-page>
  `,
})
class TestHostComponent {
  readonly title = signal('Página de prueba');
  readonly subtitle = signal<string | undefined>(undefined);
  readonly backLink = signal<string | readonly unknown[] | UrlTree | undefined>(undefined);
  readonly backLabel = signal<string | undefined>(undefined);
  readonly backQueryParams = signal<Params | null>(null);
}

describe('PageComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let element: HTMLElement;
  const parentCrumb = signal<PageCrumb | null>(null);

  beforeEach(() => {
    TestBed.resetTestingModule();
    parentCrumb.set(null);

    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: BreadcrumbService,
          useValue: {
            parent: parentCrumb,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
  });

  it('renders exactly one h1 with the title text and matching aria-labelledby on the section', () => {
    host.title.set('Mis Cursos');
    fixture.detectChanges();

    const titles = element.querySelectorAll('generic-title');
    expect(titles).toHaveLength(1);
    expect(titles[0].textContent?.trim()).toBe('Mis Cursos');

    const heading = element.querySelector('generic-title [role="heading"]');
    expect(heading?.getAttribute('aria-level')).toBe('1');
    expect(element.querySelectorAll('[aria-level="1"]')).toHaveLength(1);

    const section = element.querySelector('section.page');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('aria-labelledby')).toBe(titles[0].getAttribute('id'));
  });

  it('shows no back link on a section home', () => {
    parentCrumb.set(null);
    fixture.detectChanges();

    expect(element.querySelector('app-back-link')).toBeNull();
    expect(element.querySelector('a.back')).toBeNull();
  });

  it('links back to the parent crumb with its label and accessible name', () => {
    parentCrumb.set({ label: 'Usuarios', path: '/admin/users' });
    fixture.detectChanges();

    const link = element.querySelector<HTMLAnchorElement>('app-back-link a.back');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/admin/users');
    expect(link?.textContent).toContain('Usuarios');
    expect(link?.getAttribute('aria-label')).toBe('Volver a Usuarios');
  });

  it('explicit backLink keeps its query and does not borrow the parent name when backLabel is omitted', () => {
    parentCrumb.set({ label: 'Consumo IA', path: '/admin/ai-consumption' });
    host.backLink.set(['/admin', 'ai-consumption']);
    host.backQueryParams.set({ period: '7d', tab: 'costs' });
    fixture.detectChanges();

    const link = element.querySelector<HTMLAnchorElement>('app-back-link a.back');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/admin/ai-consumption?period=7d&tab=costs');
    expect(link?.textContent).toContain('Volver');
    expect(link?.textContent).not.toContain('Consumo IA');
    expect(link?.hasAttribute('aria-label')).toBe(false);
  });

  it('explicit backLink uses custom backLabel when provided', () => {
    parentCrumb.set({ label: 'Consumo IA', path: '/admin/ai-consumption' });
    host.backLink.set(['/admin', 'custom-dest']);
    host.backLabel.set('Panel anterior');
    fixture.detectChanges();

    const link = element.querySelector<HTMLAnchorElement>('app-back-link a.back');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/admin/custom-dest');
    expect(link?.textContent).toContain('Panel anterior');
    expect(link?.getAttribute('aria-label')).toBe('Volver a Panel anterior');
  });

  it('shows only the title, and puts the subtitle in an "i" beside it', () => {
    fixture.detectChanges();
    expect(element.querySelector('.heading app-help-hint')).toBeNull();

    host.subtitle.set('Subtítulo explicativo');
    fixture.detectChanges();

    // Nothing under the title, so the header keeps one height; the text is one click away
    expect(element.querySelector('generic-subtitle')).toBeNull();
    expect(element.querySelector('.head')?.textContent).not.toContain('Subtítulo explicativo');
    expect(element.querySelector('.heading app-help-hint')).not.toBeNull();
  });

  it('projects actions and default body content into the page', () => {
    fixture.detectChanges();

    const actionBtn = element.querySelector('.actions .test-action');
    expect(actionBtn).not.toBeNull();
    expect(actionBtn?.textContent?.trim()).toBe('Crear');

    const body = element.querySelector('p.test-body');
    expect(body).not.toBeNull();
    expect(body?.textContent?.trim()).toBe('Contenido principal');
  });
});

@Component({
  imports: [PageComponent],
  template: `
    <app-page title="Parámetros de cursos"><p>Contenido</p></app-page>
  `,
})
class TabsHostComponent {}

describe('PageComponent with the tabs of its layout', () => {
  const tabs = signal<PageTabsView | null>({
    title: 'Configuración',
    items: [
      { id: '/admin/parameters', href: '/admin/parameters', label: 'Parámetros de cursos' },
      { id: '/admin/settings', href: '/admin/settings', label: 'Configuración del sistema' },
    ],
    activeId: '/admin/parameters',
    navLabel: 'Secciones',
  });

  const render = (): { fixture: ComponentFixture<TabsHostComponent>; element: HTMLElement } => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TabsHostComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        // The parent crumb exists, so a missing back link is the tabs' doing
        {
          provide: BreadcrumbService,
          useValue: { parent: signal({ label: 'Configuración', path: '/admin/parameters' }) },
        },
        { provide: PAGE_TABS, useValue: tabs },
      ],
    });
    const fixture = TestBed.createComponent(TabsHostComponent);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  };

  it('draws the tabs of the layout and names their group in the h1, so it never repeats the tab', () => {
    // GIVEN a layout with two URL tabs of the "Configuración" group
    // WHEN
    const { element } = render();

    // THEN
    const tabList = element.querySelector('app-route-tabs');
    expect(tabList?.querySelectorAll('a.tpi-tab')).toHaveLength(2);
    expect(tabList?.querySelector('[aria-current="page"]')?.textContent).toContain(
      'Parámetros de cursos',
    );
    expect(element.querySelector('[aria-level="1"]')?.textContent?.trim()).toBe('Configuración');
  });

  it('puts the tabs under the title in the band and shows no back link on a section home', () => {
    // GIVEN a parent crumb, which a screen without tabs would turn into a back link
    // WHEN
    const { element } = render();

    // THEN the siblings are the tabs, not a step back
    expect(element.querySelector('app-back-link')).toBeNull();
    // One band holds the title row and, under it, the tabs; the whole band stays in view
    const band = element.querySelector('section.page > header.band');
    const order = [...(band?.children ?? [])].map(
      child => child.className || child.tagName.toLowerCase(),
    );
    expect(order).toEqual(['head', 'app-route-tabs']);
  });
});
