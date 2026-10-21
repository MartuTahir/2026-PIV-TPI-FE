import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { CatalogManagePageComponent } from './catalog-manage-page.component';

const CATALOG_URL = '/api/market/courses/C1/catalog/manage';

describe('CatalogManagePageComponent', () => {
  let fixture: ComponentFixture<CatalogManagePageComponent>;
  let http: HttpTestingController;
  const courseClosed = signal(false);
  const readOnlyProfessor = signal(false);
  const courseName = signal<string | null>('Programación IV');
  const contextResolved = signal(true);

  beforeEach(() => {
    courseClosed.set(false);
    readOnlyProfessor.set(false);
    courseName.set('Programación IV');
    contextResolved.set(true);
  });

  function element(): HTMLElement {
    return elementOf(fixture);
  }

  function text(): string {
    return textOf(fixture);
  }

  async function renderAs(role: Role): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CatalogManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        courseMarketContextDouble(courseClosed, {
          name: courseName,
          readOnly: readOnlyProfessor,
          resolved: contextResolved,
        }),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(CatalogManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  function buttonNamed(label: string, root: ParentNode = element()): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(button =>
      button.textContent?.trim().startsWith(label),
    );
  }

  function offerCards(): HTMLElement[] {
    return Array.from(element().querySelectorAll<HTMLElement>('app-catalog-offer'));
  }

  function cardOf(name: string): HTMLElement {
    const card = offerCards().find(candidate => candidate.textContent?.includes(name));
    if (!card) {
      throw new Error(`No card for ${name}`);
    }
    return card;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows the forbidden state and makes no request for a STUDENT', async () => {
    await renderAs('STUDENT');

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('loads the catalog and renders the page for a PROFESSOR and a GESTOR', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(CATALOG_URL).flush([]);
    await settle();

    expect(element().querySelector('h1')?.textContent).toContain('Programación IV');
    expect(text()).toContain('Escudos, potenciadores y vidas que tus alumnos pueden comprar');
    expect(text()).not.toContain('No tenés permisos para gestionar esta vitrina');

    TestBed.resetTestingModule();
    await renderAs('GESTOR');
    http.expectOne(CATALOG_URL).flush([]);
    await settle();
    expect(element().querySelector('h1')?.textContent).toContain('Programación IV');
  });

  it('falls back to a generic heading while the cohort name is unknown', async () => {
    courseName.set(null);
    await renderAs('PROFESSOR');
    http.expectOne(CATALOG_URL).flush([]);
    await settle();

    expect(element().querySelector('h1')?.textContent).toContain('Catálogo');
  });

  it('links back to the vitrinas list', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(CATALOG_URL).flush([]);
    await settle();

    const back = element().querySelector<HTMLAnchorElement>('a.back');
    expect(back?.textContent).toContain('Vitrinas');
    expect(back?.getAttribute('href')).toBe('/marketplace');
  });

  const managementOffers = [
    {
      id: 101,
      courseId: 'C1',
      templateId: 'shield',
      itemType: 'SHIELD',
      name: 'Escudo Arcano',
      description: 'Protege un intento.',
      coinPrice: 350,
      totalStock: 10,
      availableStock: 4,
      unitsSold: 6,
      limitedStock: true,
      active: true,
      configuration: {
        charges: 1,
        applicableChallenges: 'ALL',
        effectSummary: 'Absorbe un fallo.',
      },
    },
    {
      id: 102,
      courseId: 'C1',
      templateId: 'life',
      itemType: 'LIFE',
      name: 'Vida extra',
      description: 'Recupera una oportunidad.',
      coinPrice: 150,
      totalStock: null,
      availableStock: null,
      unitsSold: 2,
      limitedStock: false,
      active: false,
      configuration: { livesGranted: 1, effectSummary: 'Agrega una vida.' },
    },
    {
      // tpi-market keeps `active = true` once the publication deadline passes.
      id: 103,
      courseId: 'C1',
      templateId: 'boost-xp',
      itemType: 'BOOST_XP',
      name: 'Potenciador de temporada',
      description: 'Solo durante el parcial.',
      coinPrice: 200,
      totalStock: null,
      availableStock: null,
      unitsSold: 1,
      limitedStock: false,
      active: true,
      publicationExpiresAt: '2020-01-01T00:00:00',
      configuration: {
        multiplier: 1.5,
        boostMode: 'PER_EXAM',
        attempts: 1,
        effectSummary: 'Multiplica la XP de un examen.',
      },
    },
  ];

  async function renderOffers(offers: unknown[] = managementOffers): Promise<void> {
    await renderAs('PROFESSOR');
    http.expectOne(CATALOG_URL).flush(offers);
    await settle();
  }

  /** `count` extra active shield offers named "Escudo 1", "Escudo 2"... */
  function extraShields(count: number): unknown[] {
    return Array.from({ length: count }, (_, index) => ({
      ...managementOffers[0],
      id: 200 + index,
      name: `Escudo ${index + 1}`,
      description: undefined,
      unitsSold: 0,
      configuration: { charges: 1, applicableChallenges: 'ALL', effectSummary: 'Cubre un fallo.' },
    }));
  }

  describe('stats', () => {
    it('shows the total, the active offers, the units sold and the coins spent', async () => {
      await renderOffers();

      const stats = Array.from(element().querySelectorAll('dl.stats > div')).map(stat =>
        textOf(stat as HTMLElement),
      );
      expect(stats[0]).toContain('Ofertas');
      expect(stats[0]).toContain('3');
      // The expired offer is not active even though tpi-market still flags it.
      expect(stats[1]).toContain('Activas');
      expect(stats[1]).toContain('1');
      expect(stats[2]).toContain('Unidades vendidas');
      expect(stats[2]).toContain('9');
      // 6 x 350 + 2 x 150 + 1 x 200: units sold at the current price, an approximation.
      expect(stats[3]).toContain('Monedas gastadas');
      expect(stats[3]).toContain('2.600');
    });
  });

  describe('listing', () => {
    it('renders one card per offer without visible ids or purchase buttons', async () => {
      await renderOffers();

      expect(offerCards().length).toBe(3);
      expect(element().querySelector('app-purchase-button')).toBeNull();
      expect(text()).not.toContain('#101');
      expect(text()).toContain('Activa');
      expect(text()).toContain('Pausada');
      expect(text()).toContain('Vencida');
    });

    it('lists one tab per item type with plural labels', async () => {
      await renderOffers();

      const labels = Array.from(element().querySelectorAll('[role="tab"]')).map(tab =>
        tab.textContent?.trim(),
      );
      expect(labels).toEqual([
        'Todas',
        'Escudos',
        'Potenciadores de XP',
        'Potenciadores de monedas',
        'Vidas extra',
      ]);
    });

    it('filters by type with the tabs, with keyboard navigation of the kit tabs', async () => {
      await renderOffers();
      const page = fixture.componentInstance;

      element()
        .querySelector<HTMLButtonElement>('[data-tab-id="all"]')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();

      expect(page.selectedCategory()).toBe('SHIELD');
      expect(offerCards().length).toBe(1);
      expect(offerCards()[0].textContent).toContain('Escudo Arcano');
    });

    it('counts the status filters within the chosen type, expired offers included', async () => {
      await renderOffers();
      const labelsOf = (): string[] =>
        Array.from(element().querySelectorAll('generic-segmented button')).map(button =>
          textOf(button as HTMLElement).trim(),
        );

      expect(labelsOf()).toEqual(['Todas 3', 'Activas 1', 'Pausadas 1', 'Vencidas 1']);

      fixture.componentInstance.selectedCategory.set('LIFE');
      fixture.detectChanges();
      expect(labelsOf()).toEqual(['Todas 1', 'Activas 0', 'Pausadas 1', 'Vencidas 0']);
    });

    it('filters by status, treating an expired offer as expired and not active', async () => {
      await renderOffers();

      buttonNamed('Vencidas')?.click();
      fixture.detectChanges();
      expect(offerCards().length).toBe(1);
      expect(offerCards()[0].textContent).toContain('Potenciador de temporada');

      buttonNamed('Activas')?.click();
      fixture.detectChanges();
      expect(offerCards().length).toBe(1);
      expect(offerCards()[0].textContent).toContain('Escudo Arcano');

      buttonNamed('Pausadas')?.click();
      fixture.detectChanges();
      expect(offerCards()[0].textContent).toContain('Vida extra');
    });

    it('searches name, description and effect, ignoring case and outer spaces', async () => {
      await renderOffers();
      const search = element().querySelector<HTMLInputElement>('generic-search-field input');
      expect(search?.getAttribute('placeholder')).toBe('Buscá por nombre o efecto');

      const type = (value: string): void => {
        if (search) {
          search.value = value;
          search.dispatchEvent(new Event('input', { bubbles: true }));
        }
        fixture.detectChanges();
      };
      const found = (): string[] =>
        offerCards().map(card => card.querySelector('h3')?.textContent?.trim() ?? '');

      type('  ESCUDO  ');
      expect(found()).toEqual(['Escudo Arcano']);
      type('oportunidad');
      expect(found()).toEqual(['Vida extra']);
      type('absorbe');
      expect(found()).toEqual(['Escudo Arcano']);
    });

    it('ignores accents and case when searching', async () => {
      await renderOffers([
        { ...managementOffers[0], id: 301, name: 'Protección total', description: undefined },
        { ...managementOffers[1], id: 302 },
      ]);
      const page = fixture.componentInstance;

      page.searchQuery.set('  PROTECCION ');
      fixture.detectChanges();
      expect(offerCards().length).toBe(1);
      expect(offerCards()[0].textContent).toContain('Protección total');

      page.searchQuery.set('protección');
      fixture.detectChanges();
      expect(offerCards().length).toBe(1);
    });

    it('announces the result count in one polite status line, not on the whole grid', async () => {
      await renderOffers();
      const status = (): string | undefined =>
        element().querySelector('.results-status')?.textContent?.trim();

      expect(element().querySelector('.offers[aria-live]')).toBeNull();
      expect(element().querySelector('.results-status')?.getAttribute('aria-live')).toBe('polite');
      expect(status()).toBe('3 ofertas');

      fixture.componentInstance.selectedCategory.set('LIFE');
      fixture.detectChanges();
      expect(status()).toBe('1 oferta');

      fixture.componentInstance.searchQuery.set('zzz');
      fixture.detectChanges();
      expect(status()).toBe('Ninguna oferta coincide con esos filtros.');
    });

    it('groups the back link and the heading in one header block', async () => {
      await renderOffers();

      const block = element().querySelector('.head-block');
      expect(block?.querySelector('a.back')).not.toBeNull();
      expect(block?.querySelector('h1')).not.toBeNull();
    });

    it('turns an offer expired when its deadline passes while the page is open', async () => {
      await renderAs('PROFESSOR');
      http
        .expectOne(CATALOG_URL)
        .flush([{ ...managementOffers[0], publicationExpiresAt: '2026-10-04T15:00:00' }]);
      await settle();
      const page = fixture.componentInstance;

      page.now.set(new Date(Date.UTC(2026, 9, 4, 14, 59, 59)));
      expect(page.activeOffersCount()).toBe(1);
      fixture.detectChanges();
      expect(text()).toContain('Activa');

      page.now.set(new Date(Date.UTC(2026, 9, 4, 15, 0, 0)));
      fixture.detectChanges();
      expect(page.activeOffersCount()).toBe(0);
      expect(text()).toContain('Vencida');
    });
  });

  describe('empty states', () => {
    it('invites to publish the first offer and hides stats, tabs and tools of an empty vitrina', async () => {
      await renderOffers([]);

      expect(text()).toContain('Esta vitrina está vacía.');
      expect(text()).toContain('Tus alumnos todavía no tienen nada para comprar.');
      expect(element().querySelector('generic-empty-state generic-item-icon')).not.toBeNull();
      expect(element().querySelector('dl.stats')).toBeNull();
      expect(element().querySelector('generic-tabs')).toBeNull();
      expect(element().querySelector('generic-search-field')).toBeNull();

      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      buttonNamed('Publicar la primera oferta')?.click();
      expect(navigate).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'publish']);
    });

    it('says no offer matches the filters and clears them from the empty state', async () => {
      await renderOffers();
      const page = fixture.componentInstance;
      page.selectedCategory.set('LIFE');
      page.statusFilter.set('ACTIVE');
      page.searchQuery.set('algo');
      fixture.detectChanges();

      expect(offerCards().length).toBe(0);
      expect(text()).toContain('Ninguna oferta coincide con esos filtros.');
      expect(text()).not.toContain('Esta vitrina está vacía.');

      buttonNamed('Limpiar filtros')?.click();
      fixture.detectChanges();

      expect(page.selectedCategory()).toBe('all');
      expect(page.statusFilter()).toBe('ALL');
      expect(page.searchQuery()).toBe('');
      expect(offerCards().length).toBe(3);
    });
  });

  describe('list view', () => {
    it('switches the same offers to compact rows and back', async () => {
      await renderOffers();
      expect(element().querySelector('.row')).toBeNull();

      fixture.componentInstance.view.set('list');
      fixture.detectChanges();
      expect(element().querySelectorAll('.row').length).toBe(3);
      expect(element().querySelector('.offers')?.getAttribute('data-view')).toBe('list');

      fixture.componentInstance.view.set('cards');
      fixture.detectChanges();
      expect(element().querySelector('.row')).toBeNull();
    });
  });

  describe('pagination', () => {
    it('shows six offers per page and a pager only above six results', async () => {
      await renderOffers();
      expect(element().querySelector('generic-pagination')).toBeNull();

      TestBed.resetTestingModule();
      await renderOffers([...managementOffers, ...extraShields(5)]);

      expect(offerCards().length).toBe(6);
      expect(element().querySelector('generic-pagination')).not.toBeNull();
      expect(text()).toContain('ofertas');
    });

    it('moves to the next page and returns to the first one when a filter changes', async () => {
      await renderOffers([...managementOffers, ...extraShields(5)]);
      const page = fixture.componentInstance;

      page.requestedPage.set(1);
      fixture.detectChanges();
      expect(offerCards().length).toBe(2);

      page.statusFilter.set('ACTIVE');
      fixture.detectChanges();
      expect(page.page()).toBe(0);

      page.requestedPage.set(1);
      page.selectedCategory.set('SHIELD');
      fixture.detectChanges();
      expect(page.page()).toBe(0);

      page.requestedPage.set(1);
      page.searchQuery.set('escudo');
      fixture.detectChanges();
      expect(page.page()).toBe(0);
    });

    it('keeps the pager on the last page that still exists when the list shrinks', async () => {
      await renderOffers([...managementOffers, ...extraShields(6)]);
      const page = fixture.componentInstance;
      page.statusFilter.set('ACTIVE');
      page.requestedPage.set(1);
      fixture.detectChanges();
      expect(page.page()).toBe(1);
      expect(offerCards().length).toBe(1);

      page.catalog.reload();
      fixture.detectChanges();
      http.expectOne(CATALOG_URL).flush([managementOffers[0], ...extraShields(5)]);
      await settle();

      expect(page.page()).toBe(0);
      expect(offerCards().length).toBe(6);
      expect(element().querySelector('generic-pagination')).toBeNull();
    });
  });

  describe('quick toggle', () => {
    it('pauses an active offer, keeping its current values, and reloads the catalog', async () => {
      await renderOffers();
      const toast = TestBed.inject(ToastService);
      const info = vi.spyOn(toast, 'info');
      buttonNamed('Pausar', cardOf('Escudo Arcano'))?.click();
      fixture.detectChanges();

      const request = http.expectOne(`${CATALOG_URL}/101`);
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({
        customName: 'Escudo Arcano',
        customDescription: 'Protege un intento.',
        coinPrice: 350,
        active: false,
      });

      // While the request is in flight the actions of that card wait.
      expect(buttonNamed('Pausar', cardOf('Escudo Arcano'))?.disabled).toBe(true);
      expect(buttonNamed('Editar', cardOf('Escudo Arcano'))?.disabled).toBe(true);
      expect(buttonNamed('Editar', cardOf('Vida extra'))?.disabled).toBe(false);

      request.flush({ ...managementOffers[0], active: false });
      fixture.detectChanges();

      http
        .expectOne(CATALOG_URL)
        .flush([{ ...managementOffers[0], active: false }, ...managementOffers.slice(1)]);
      await settle();

      expect(info).toHaveBeenCalledWith(
        '"Escudo Arcano" se sacó de la tienda. Los que ya la compraron la conservan.',
      );
      expect(cardOf('Escudo Arcano').textContent).toContain('Pausada');
      expect(buttonNamed('Activar', cardOf('Escudo Arcano'))?.disabled).toBe(false);
    });

    it('keeps the offer busy until the reloaded catalog reflects the change', async () => {
      await renderOffers();
      buttonNamed('Pausar', cardOf('Escudo Arcano'))?.click();
      http.expectOne(`${CATALOG_URL}/101`).flush({ ...managementOffers[0], active: false });
      fixture.detectChanges();

      // The reload is still on its way: the offer must not accept a second, stale click.
      const reload = http.expectOne(CATALOG_URL);
      expect(buttonNamed('Pausar', cardOf('Escudo Arcano'))?.disabled).toBe(true);
      fixture.componentInstance.toggleOffer(101);
      http.expectNone(`${CATALOG_URL}/101`);

      reload.flush([{ ...managementOffers[0], active: false }, ...managementOffers.slice(1)]);
      await settle();

      expect(buttonNamed('Activar', cardOf('Escudo Arcano'))?.disabled).toBe(false);
    });

    it('activates a paused offer with unlimited stock without re-sending its stock', async () => {
      await renderOffers();
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      buttonNamed('Activar', cardOf('Vida extra'))?.click();

      const request = http.expectOne(`${CATALOG_URL}/102`);
      expect(request.request.body).toEqual({
        customName: 'Vida extra',
        customDescription: 'Recupera una oportunidad.',
        coinPrice: 150,
        active: true,
      });
      request.flush({ ...managementOffers[1], active: true });
      fixture.detectChanges();
      http.expectOne(CATALOG_URL).flush(managementOffers);
      await settle();

      expect(success).toHaveBeenCalledWith('"Vida extra" vuelve a estar en la tienda.');
    });

    it('does not offer the toggle on an expired offer', async () => {
      await renderOffers();

      const expired = cardOf('Potenciador de temporada');
      expect(buttonNamed('Pausar', expired)).toBeUndefined();
      expect(buttonNamed('Activar', expired)).toBeUndefined();
      expect(buttonNamed('Editar', expired)).toBeDefined();
    });

    it('reports the failure with a danger toast, frees the card and does not reload', async () => {
      await renderOffers();
      const error = vi.spyOn(TestBed.inject(ToastService), 'error');
      buttonNamed('Pausar', cardOf('Escudo Arcano'))?.click();

      http
        .expectOne(`${CATALOG_URL}/101`)
        .flush(
          { status: 409, detail: 'La oferta cambió mientras la editabas.' },
          { status: 409, statusText: 'Conflict' },
        );
      await settle();

      expect(error).toHaveBeenCalledWith('La oferta cambió mientras la editabas.');
      expect(buttonNamed('Pausar', cardOf('Escudo Arcano'))?.disabled).toBe(false);
      http.expectNone(CATALOG_URL);
    });
  });

  describe('navigation', () => {
    it('routes editing with the internal id and publishing from the head', async () => {
      await renderOffers();
      const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      buttonNamed('Editar', cardOf('Escudo Arcano'))?.click();
      expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'edit', 101]);

      buttonNamed('Publicar oferta')?.click();
      expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'publish']);
    });

    it('opens the sales summary from the head', async () => {
      await renderOffers();
      const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      buttonNamed('Resumen de ventas')?.click();

      expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'sales']);
    });

    it('opens collective goals from the head', async () => {
      await renderOffers();
      const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      buttonNamed('Metas colectivas')?.click();

      expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'goals']);
    });
  });

  describe('read-only', () => {
    it('lets a read-only professor see the catalog without publishing or editing', async () => {
      readOnlyProfessor.set(true);
      await renderOffers();

      expect(text()).toContain(
        'Estás viendo la vitrina como profesor de solo lectura. Solo el titular puede publicar o editar ofertas.',
      );
      expect(buttonNamed('Publicar oferta')).toBeUndefined();
      expect(buttonNamed('Resumen de ventas')).toBeDefined();
      expect(offerCards().length).toBe(3);
      offerCards().forEach(card => expect(card.querySelector('button')).toBeNull());
      expect(text()).not.toContain('Curso cerrado');
    });

    it('treats the cohort as read-only until its context resolves', async () => {
      contextResolved.set(false);
      await renderOffers();

      expect(buttonNamed('Publicar oferta')).toBeUndefined();
      offerCards().forEach(card => expect(card.querySelector('button')).toBeNull());
      fixture.componentInstance.toggleOffer(101);
      http.expectNone(`${CATALOG_URL}/101`);

      contextResolved.set(true);
      fixture.detectChanges();

      expect(buttonNamed('Publicar oferta')).toBeDefined();
      expect(buttonNamed('Pausar', cardOf('Escudo Arcano'))).toBeDefined();
    });

    it('shows the closed notice and no actions when the course is closed', async () => {
      courseClosed.set(true);
      await renderOffers();

      expect(text()).toContain('Curso cerrado');
      expect(text()).toContain('no se pueden publicar ni editar ofertas');
      expect(text()).toContain('cursada terminada');
      expect(buttonNamed('Publicar oferta')).toBeUndefined();
      offerCards().forEach(card => expect(card.querySelector('button')).toBeNull());
      // The history stays visible.
      expect(offerCards().length).toBe(3);
    });

    it('does not navigate to publish or edit nor toggle when read-only', async () => {
      courseClosed.set(true);
      await renderOffers();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      fixture.componentInstance.goToPublish();
      fixture.componentInstance.editOffer(101);
      fixture.componentInstance.toggleOffer(101);

      expect(navigate).not.toHaveBeenCalled();
      http.expectNone(() => true);
    });

    it('offers no call to action on an empty vitrina', async () => {
      readOnlyProfessor.set(true);
      await renderOffers([]);

      expect(text()).toContain('Esta vitrina está vacía.');
      expect(buttonNamed('Publicar la primera oferta')).toBeUndefined();
    });
  });

  describe('load states', () => {
    it('shows the forbidden state instead of the generic callout on a 403', async () => {
      await renderAs('PROFESSOR');

      http
        .expectOne(CATALOG_URL)
        .flush(
          { status: 403, detail: 'No estás asignado a esta cohorte.' },
          { status: 403, statusText: 'Forbidden' },
        );
      await settle();

      expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
      expect(text()).not.toContain('No pudimos cargar el catálogo');
    });

    it('shows card skeletons while loading, never an empty vitrina', async () => {
      await renderAs('PROFESSOR');

      expect(element().querySelector('generic-skeleton')).not.toBeNull();
      // A busy ancestor would defer the loading announcement until loading ends.
      expect(element().querySelector('[role="status"]')?.closest('[aria-busy="true"]')).toBeNull();
      expect(
        element().querySelector('generic-skeleton')?.closest('[aria-busy="true"]'),
      ).not.toBeNull();
      expect(element().querySelector('[role="status"]')?.textContent?.trim()).toBe(
        'Cargando ofertas...',
      );
      expect(text()).not.toContain('Esta vitrina está vacía.');
      http.expectOne(CATALOG_URL).flush([]);
      await settle();
    });

    it('keeps the error callout and retry on a 500', async () => {
      await renderAs('PROFESSOR');

      http.expectOne(CATALOG_URL).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();

      expect(text()).toContain('No pudimos cargar el catálogo');

      buttonNamed('Reintentar')?.click();
      fixture.detectChanges();
      expect(text()).not.toContain('Esta vitrina está vacía.');

      http.expectOne(CATALOG_URL).flush([]);
      await settle();

      expect(text()).not.toContain('No pudimos cargar el catálogo');
    });
  });
});
