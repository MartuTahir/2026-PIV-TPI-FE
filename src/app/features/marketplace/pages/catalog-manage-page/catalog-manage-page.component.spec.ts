import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { CatalogManagePageComponent } from './catalog-manage-page.component';

const CATALOG_URL = '/api/market/courses/C1/catalog/manage';

describe('CatalogManagePageComponent', () => {
  let fixture: ComponentFixture<CatalogManagePageComponent>;
  let http: HttpTestingController;
  const courseClosed = signal(false);

  beforeEach(() => courseClosed.set(false));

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
        provideHttpClient(),
        provideHttpClientTesting(),
        courseMarketContextDouble(courseClosed),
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

  it('shows the forbidden state and makes no request for a STUDENT', async () => {
    await renderAs('STUDENT');

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('loads the catalog and renders the dashboard for a PROFESSOR', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(CATALOG_URL).flush([]);
    fixture.detectChanges();

    expect(text()).toContain('Gestión del catálogo');
    expect(text()).not.toContain('No tenés permisos para gestionar esta vitrina');
  });

  it('loads the catalog and renders the dashboard for a GESTOR', async () => {
    await renderAs('GESTOR');

    http.expectOne(CATALOG_URL).flush([]);
    fixture.detectChanges();

    expect(text()).toContain('Gestión del catálogo');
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

  async function renderOffers(): Promise<void> {
    await renderAs('PROFESSOR');
    http.expectOne(CATALOG_URL).flush(managementOffers);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('renders shared management cards without visible ids or purchase buttons', async () => {
    await renderOffers();
    expect(element().querySelectorAll('app-offer-card').length).toBe(3);
    expect(element().querySelector('app-purchase-button')).toBeNull();
    expect(text()).not.toContain('#101');
    expect(text()).not.toContain('#102');
    expect(text()).toContain('Todas (3)');
    expect(text()).toContain('Activas (1)');
    expect(text()).toContain('Inactivas (1)');
    expect(text()).toContain('Vencidas (1)');
  });

  it('shows the closed notice and disables publishing and editing when the course is closed', async () => {
    courseClosed.set(true);
    await renderOffers();

    expect(text()).toContain('Curso cerrado');
    expect(text()).toContain('no se pueden publicar ni editar ofertas');
    expect(
      element().querySelector<HTMLButtonElement>('.publish-offer-action button')?.disabled,
    ).toBe(true);
    const editButtons = element().querySelectorAll<HTMLButtonElement>('.edit-action button');
    expect(editButtons.length).toBeGreaterThan(0);
    editButtons.forEach(button => expect(button.disabled).toBe(true));
    // The history stays visible, read-only.
    expect(element().querySelectorAll('app-offer-card').length).toBe(3);
  });

  it('does not navigate to publish or edit when the course is closed', async () => {
    courseClosed.set(true);
    await renderOffers();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    fixture.componentInstance.goToPublish();
    fixture.componentInstance.editOffer(101);

    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows no closed notice and keeps publishing enabled while the course is open', async () => {
    await renderOffers();

    expect(text()).not.toContain('Curso cerrado');
    expect(
      element().querySelector<HTMLButtonElement>('.publish-offer-action button')?.disabled,
    ).toBe(false);
  });

  it('counts an expired offer as expired, not active, even though tpi-market still flags it active', async () => {
    await renderOffers();
    const page = fixture.componentInstance;

    expect(page.activeOffersCount()).toBe(1);
    page.statusFilter.set('EXPIRED');
    fixture.detectChanges();
    expect(page.displayedOffers().map(offer => offer.id)).toEqual([103]);
    expect(text()).toContain('Vencida');
  });

  it('turns an offer expired when its deadline passes while the page is open', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(CATALOG_URL)
      .flush([{ ...managementOffers[0], publicationExpiresAt: '2026-10-04T15:00:00' }]);
    await fixture.whenStable();
    const page = fixture.componentInstance;
    const stateOf101 = (): string | undefined =>
      page.offerCards().find(item => item.id === 101)?.administration.publicationState;

    page.now.set(new Date(Date.UTC(2026, 9, 4, 14, 59, 59)));
    expect(stateOf101()).toBe('ACTIVE');
    expect(page.activeOffersCount()).toBe(1);

    page.now.set(new Date(Date.UTC(2026, 9, 4, 15, 0, 0)));
    expect(stateOf101()).toBe('EXPIRED');
    expect(page.activeOffersCount()).toBe(0);
    expect(page.countByStatus('EXPIRED')).toBe(1);
  });

  it('combines category, status and case-insensitive description search', async () => {
    await renderOffers();
    const page = fixture.componentInstance;
    page.selectedCategory.set('LIFE');
    page.statusFilter.set('INACTIVE');
    page.searchQuery.set('  OPORTUNIDAD  ');
    fixture.detectChanges();
    expect(page.displayedOffers().map(offer => offer.id)).toEqual([102]);
    expect(element().querySelectorAll('app-offer-card').length).toBe(1);
    page.statusFilter.set('ACTIVE');
    fixture.detectChanges();
    expect(text()).toContain('No hay ofertas');
    page.selectedCategory.set('all');
    page.statusFilter.set('ALL');
    page.searchQuery.set('');
    fixture.detectChanges();
    expect(element().querySelectorAll('app-offer-card').length).toBe(3);
    expect(page.totalUnitsSold()).toBe(9);
  });

  it('keeps keyboard navigation of the original family tabs', async () => {
    await renderOffers();
    const first = element().querySelector<HTMLButtonElement>('[data-tab-id="all"]');
    first?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedCategory()).toBe('SHIELD');
    expect(element().querySelector('[data-tab-id="SHIELD"]')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(fixture.componentInstance.displayedOffers().map(offer => offer.id)).toEqual([101]);
  });

  it('routes editing with the internal id and preserves publishing navigation', async () => {
    await renderOffers();
    const router = TestBed.inject(Router);
    const navigation = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    element().querySelector<HTMLButtonElement>('.edit-action button')?.click();
    expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'edit', 101]);
    fixture.componentInstance.goToPublish();
    expect(navigation).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'publish']);
  });

  it('shows the forbidden state instead of the generic callout on a 403', async () => {
    await renderAs('PROFESSOR');

    http
      .expectOne(CATALOG_URL)
      .flush(
        { status: 403, detail: 'No estás asignado a esta cohorte.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    expect(text()).not.toContain('No pudimos cargar el catálogo');
  });

  it('keeps the existing error callout and retry on a 500', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(CATALOG_URL).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No pudimos cargar el catálogo');

    const retryButton = Array.from(element().querySelectorAll('button')).find(button =>
      button.textContent?.trim().startsWith('Reintentar'),
    );
    retryButton?.click();
    fixture.detectChanges();

    http.expectOne(CATALOG_URL).flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).not.toContain('No pudimos cargar el catálogo');
  });
});
