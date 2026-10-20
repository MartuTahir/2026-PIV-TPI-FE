import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { expect, vi } from 'vitest';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { GoalSummary } from '../../data-access/course-goals-manage.models';
import { CourseGoalsManagePageComponent } from './course-goals-manage-page.component';

const GOALS_BASE_URL = '/api/market/courses/C1/goals';

describe('CourseGoalsManagePageComponent', () => {
  let fixture: ComponentFixture<CourseGoalsManagePageComponent>;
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

  async function renderAs(role: Role, i18n: Provider = provideSpanishI18n()): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CourseGoalsManagePageComponent],
      providers: [
        provideRouter([]),
        i18n,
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

    fixture = TestBed.createComponent(CourseGoalsManagePageComponent);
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

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function rowActionNames(): (string | null)[] {
    return Array.from(
      element().querySelectorAll('ul.goals-list app-goal-row .actions [aria-label]'),
    ).map(action => action.getAttribute('aria-label'));
  }

  function buttonNamed(label: string, root: ParentNode = element()): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(b =>
      b.textContent?.trim().includes(label),
    );
  }

  const sampleGoals: GoalSummary[] = [
    {
      goalId: 10,
      title: 'Meta de parcial',
      benefitType: 'ITEM',
      status: 'OPEN',
      targetAmount: 500,
      confirmedAmount: 250,
      progressPercent: 50,
      contributorsCount: 5,
      contributionMode: 'FREE',
      closesAt: '2026-11-01T12:00:00Z',
      remainingSeconds: 3600,
    },
    {
      goalId: 11,
      title: 'Borrador de meta',
      benefitType: 'EXTERNAL',
      status: 'DRAFT',
      targetAmount: 1000,
      confirmedAmount: 0,
      progressPercent: 0,
      contributorsCount: 0,
      contributionMode: 'FIXED',
      closesAt: '2026-12-01T12:00:00Z',
      remainingSeconds: 0,
    },
  ];

  it('shows forbidden state for a STUDENT and makes no request', async () => {
    await renderAs('STUDENT');
    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('loads goals list for a PROFESSOR and displays goal cards', async () => {
    await renderAs('PROFESSOR');

    const req = http.expectOne(r => r.url === GOALS_BASE_URL);
    expect(req.request.method).toBe('GET');
    req.flush({
      content: sampleGoals,
      page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
    });
    await settle();

    expect(text()).toContain('Metas colectivas');
    expect(text()).toContain('Meta de parcial');
    expect(text()).toContain('Borrador de meta');
  });

  it('names the back link after the showcase management it leads to (issue #11153)', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const back = element().querySelector<HTMLAnchorElement>('a.back');
    expect(back?.textContent?.trim()).toBe('Volver a la gestión de la vitrina');
    expect(back?.getAttribute('href')).toBe('/marketplace/manage/C1');
  });

  it('groups the thousands of the progress amounts in the list view (G11)', async () => {
    localStorage.setItem('tpi.view.marketplace.goals', 'list');
    await renderAs('PROFESSOR');
    const big = { ...sampleGoals[0], confirmedAmount: 123456789, targetAmount: 987654321 };
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({ content: [big], page: { size: 12, number: 0, totalElements: 1, totalPages: 1 } });
    await settle();
    localStorage.removeItem('tpi.view.marketplace.goals');

    const amounts = element().querySelector('app-goal-row .amounts')?.textContent;
    expect(amounts?.replace(/\s+/g, ' ').trim()).toBe('123.456.789 / 987.654.321 (50%)');
  });

  it('renders empty state when no goals exist and links to create', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: [],
        page: { size: 12, number: 0, totalElements: 0, totalPages: 0 },
      });
    await settle();

    expect(text()).toContain('Todavía no hay metas colectivas');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    buttonNamed('Crear la primera meta')?.click();
    expect(navigate).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'goals', 'publish']);
  });

  it('filters by status when tab is changed', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    // Select DRAFT tab
    fixture.componentInstance.selectedStatus.set('DRAFT');
    fixture.detectChanges();

    const req = http.expectOne(r => r.url === GOALS_BASE_URL && r.params.get('status') === 'DRAFT');
    req.flush({
      content: [sampleGoals[1]],
      page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
    });
    await settle();

    expect(text()).toContain('Borrador de meta');
    expect(text()).not.toContain('Meta de parcial');
  });

  it('offers and requests goals that are forfeiting', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    expect(fixture.componentInstance.statusTabs().map(tab => tab.id)).toContain('FORFEITING');
    fixture.componentInstance.onStatusChange('FORFEITING');
    fixture.detectChanges();

    const req = http.expectOne(
      r => r.url === GOALS_BASE_URL && r.params.get('status') === 'FORFEITING',
    );
    req.flush({ content: [], page: { size: 12, number: 0, totalElements: 0, totalPages: 0 } });
    await settle();
  });

  it('publishes a draft goal directly and reloads list', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');

    fixture.componentInstance.onPublishDraft(11);
    fixture.detectChanges();

    const publishReq = http.expectOne(`${GOALS_BASE_URL}/11/publish`);
    expect(publishReq.request.method).toBe('POST');
    publishReq.flush({});
    fixture.detectChanges();

    expect(successSpy).toHaveBeenCalledWith('Meta publicada.');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: [{ ...sampleGoals[1], status: 'OPEN' }],
        page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
      });
    await settle();

    // BDD-1: the published goal is listed as OPEN.
    const card = element().querySelector('app-goal-card');
    expect(card?.textContent).toContain('Borrador de meta');
    expect(card?.querySelector('generic-badge')?.textContent?.trim()).toBe('Abierta');
  });

  it('opens cancel modal and cancels an open goal', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');

    fixture.componentInstance.openCancelModal(10);
    fixture.detectChanges();
    expect(fixture.componentInstance.cancelModalOpen()).toBe(true);

    fixture.componentInstance.confirmCancel();
    fixture.detectChanges();

    const cancelReq = http.expectOne(`${GOALS_BASE_URL}/10/cancel`);
    expect(cancelReq.request.method).toBe('POST');
    cancelReq.flush({});
    fixture.detectChanges();

    expect(successSpy).toHaveBeenCalledWith('Meta cancelada.');
    expect(fixture.componentInstance.cancelModalOpen()).toBe(false);

    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: [{ ...sampleGoals[0], status: 'CANCELLED' }],
        page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
      });
    await settle();
  });

  it('opens discard modal and deletes a draft goal', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');

    fixture.componentInstance.openDiscardModal(11);
    fixture.detectChanges();
    expect(fixture.componentInstance.discardModalOpen()).toBe(true);

    fixture.componentInstance.confirmDiscard();
    fixture.detectChanges();

    const discardReq = http.expectOne(`${GOALS_BASE_URL}/11`);
    expect(discardReq.request.method).toBe('DELETE');
    discardReq.flush(null);
    fixture.detectChanges();

    expect(successSpy).toHaveBeenCalledWith('Borrador descartado.');
    expect(fixture.componentInstance.discardModalOpen()).toBe(false);

    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: [sampleGoals[0]],
        page: { size: 12, number: 0, totalElements: 1, totalPages: 1 },
      });
    await settle();
  });

  it('renders read-only view and disables create/mutations', async () => {
    readOnlyProfessor.set(true);
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    expect(fixture.componentInstance.readOnly()).toBe(true);
    expect(buttonNamed('Nueva meta')).toBeUndefined();
  });

  it('shows error callout when load fails and allows retry', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Internal Server Error' });
    await settle();

    expect(text()).toContain('No pudimos cargar');
    buttonNamed('Reintentar')?.click();
    fixture.detectChanges();

    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();
    expect(text()).not.toContain('No pudimos cargar');
  });

  it('toggles between cards and list views and persists preference to localStorage', async () => {
    localStorage.removeItem('tpi.view.marketplace.goals');
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    expect(fixture.componentInstance.viewMode()).toBe('cards');

    fixture.componentInstance.onViewModeChange('list');
    fixture.detectChanges();

    expect(fixture.componentInstance.viewMode()).toBe('list');
    expect(localStorage.getItem('tpi.view.marketplace.goals')).toBe('list');
    expect(element().querySelectorAll('ul.goals-list > li > app-goal-row').length).toBe(2);
    expect(element().querySelector('app-goal-card')).toBeNull();
    expect(
      element().querySelector('a[aria-label="Ver detalle: Meta de parcial"]')?.getAttribute('href'),
    ).toBe('/marketplace/manage/C1/goals/10');
  });

  it('offers in the list view the same per-status actions and data as the cards', async () => {
    localStorage.setItem('tpi.view.marketplace.goals', 'list');
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const labels = rowActionNames();
    // OPEN goal: view, edit and cancel.
    expect(labels).toContain('Ver detalle: Meta de parcial');
    expect(labels).toContain('Editar: Meta de parcial');
    expect(labels).toContain('Cancelar meta: Meta de parcial');
    expect(labels).not.toContain('Publicar meta: Meta de parcial');
    // DRAFT goal: view, publish, edit and discard.
    expect(labels).toContain('Publicar meta: Borrador de meta');
    expect(labels).toContain('Editar: Borrador de meta');
    expect(labels).toContain('Descartar borrador: Borrador de meta');
    expect(labels).not.toContain('Cancelar meta: Borrador de meta');
    // Benefit and modality are shown like on the cards.
    expect(text()).toContain('Beneficio externo');
    expect(text()).toContain('Cuota fija');

    element()
      .querySelector<HTMLButtonElement>('button[aria-label="Cancelar meta: Meta de parcial"]')
      ?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.cancelModalOpen()).toBe(true);
    localStorage.removeItem('tpi.view.marketplace.goals');
  });

  describe('closing and over-target states (issue #11155)', () => {
    const closingGoals: GoalSummary[] = [
      { ...sampleGoals[0], closesAt: '2026-11-01T12:00:00' },
      {
        ...sampleGoals[0],
        goalId: 12,
        title: 'Meta superada',
        status: 'FUNDED',
        targetAmount: 2000,
        confirmedAmount: 5000,
        progressPercent: 100,
      },
    ];

    async function renderGoals(view: 'cards' | 'list'): Promise<void> {
      localStorage.setItem('tpi.view.marketplace.goals', view);
      await renderAs('PROFESSOR');
      http
        .expectOne(r => r.url === GOALS_BASE_URL)
        .flush({
          content: closingGoals,
          page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
        });
      // Two hours before an OPEN goal closes, with its deadline read as UTC.
      fixture.componentInstance.now.set(new Date(Date.UTC(2026, 10, 1, 10, 0, 0)));
      await settle();
      localStorage.removeItem('tpi.view.marketplace.goals');
    }

    it('hands the page clock to the cards', async () => {
      await renderGoals('cards');

      expect(text()).toContain('Cierra pronto');
      expect(text()).toContain('Objetivo superado');

      fixture.componentInstance.now.set(new Date(Date.UTC(2026, 10, 1, 12, 0, 0)));
      fixture.detectChanges();
      expect(text()).toContain('Cierre en proceso');
    });

    it('shows the same states, the real percentage and the UTC deadline in the list view', async () => {
      await renderGoals('list');
      const [open, funded] = Array.from(element().querySelectorAll('app-goal-row'));
      const badges = (row: Element): string[] =>
        Array.from(row.querySelectorAll('generic-badge')).map(b => b.textContent?.trim() ?? '');

      expect(badges(open)).toEqual(expect.arrayContaining(['Abierta', 'Cierra pronto']));
      expect(open.querySelector('.closing .date')?.textContent?.trim()).toBe(
        new Date(Date.UTC(2026, 10, 1, 12, 0, 0)).toLocaleDateString('es-AR', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
      expect(open.querySelector('.closing .remaining')?.textContent?.trim()).toBe('quedan 2 horas');
      expect(badges(funded)).toEqual(expect.arrayContaining(['Financiada', 'Objetivo superado']));
      expect(funded.querySelector('.amounts')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        '5.000 / 2.000 (250%)',
      );
    });
  });

  it('hides every mutation in the list view for a read-only professor', async () => {
    localStorage.setItem('tpi.view.marketplace.goals', 'list');
    readOnlyProfessor.set(true);
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    expect(rowActionNames()).toEqual([
      'Ver detalle: Meta de parcial',
      'Ver detalle: Borrador de meta',
    ]);
    localStorage.removeItem('tpi.view.marketplace.goals');
  });

  it('gives the view toggle buttons the translated titles, not the kit defaults', async () => {
    // The Spanish copy matches the kit's own Spanish defaults: English tells them apart.
    await renderAs('PROFESSOR', provideEnglishI18n());
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    const buttons = Array.from(element().querySelectorAll('generic-view-toggle button'));
    expect(buttons.map(button => button.getAttribute('title'))).toEqual([
      'View as cards',
      'View as grid',
    ]);
    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Cards', 'Grid']);
  });

  it('renders the cards as a list for assistive technologies', async () => {
    localStorage.removeItem('tpi.view.marketplace.goals');
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    expect(element().querySelectorAll('ul.goals-grid > li app-goal-card').length).toBe(2);
  });

  it('moves focus to the results and announces the loaded range on page change', async () => {
    localStorage.removeItem('tpi.view.marketplace.goals');
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 14, totalPages: 2 },
      });
    await settle();

    expect(element().querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Mostrando 1–2 de 14 metas',
    );

    fixture.componentInstance.onPageChange(1);
    fixture.detectChanges();

    expect(document.activeElement).toBe(element().querySelector('.results'));
    http
      .expectOne(r => r.url === GOALS_BASE_URL && r.params.get('page') === '1')
      .flush({
        content: [sampleGoals[0], sampleGoals[1]],
        page: { size: 12, number: 1, totalElements: 14, totalPages: 2 },
      });
    await settle();

    expect(element().querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Mostrando 13–14 de 14 metas',
    );
  });

  it('moves back to the last existing page when cancelling the only goal of a filtered page', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    fixture.componentInstance.onStatusChange('OPEN');
    fixture.componentInstance.page.set(1);
    fixture.detectChanges();
    http
      .expectOne(r => r.url === GOALS_BASE_URL && r.params.get('page') === '1')
      .flush({
        content: [sampleGoals[0]],
        page: { size: 12, number: 1, totalElements: 13, totalPages: 2 },
      });
    await settle();

    fixture.componentInstance.openCancelModal(10);
    fixture.componentInstance.confirmCancel();
    fixture.detectChanges();
    http.expectOne(`${GOALS_BASE_URL}/10/cancel`).flush({});
    fixture.detectChanges();

    // The cancelled goal leaves the OPEN filter: page 1 is now past the end.
    http
      .expectOne(r => r.url === GOALS_BASE_URL && r.params.get('page') === '1')
      .flush({ content: [], page: { size: 12, number: 1, totalElements: 12, totalPages: 1 } });
    // The resource settles asynchronously and the page correction then runs in a view
    // effect. whenStable would wait forever on the corrected page's pending request.
    for (let turn = 0; turn < 5; turn++) {
      await Promise.resolve();
      fixture.detectChanges();
    }

    expect(fixture.componentInstance.page()).toBe(0);
    http
      .expectOne(r => r.url === GOALS_BASE_URL && r.params.get('page') === '0')
      .flush({
        content: [sampleGoals[0]],
        page: { size: 12, number: 0, totalElements: 12, totalPages: 1 },
      });
    await settle();

    expect(text()).toContain('Meta de parcial');
    expect(text()).not.toContain('No hay metas con el estado seleccionado');
  });

  it('starts again from the first page when the course changes', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 25, totalPages: 3 },
      });
    await settle();

    fixture.componentInstance.page.set(2);
    fixture.componentRef.setInput('courseId', 'C2');
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
    http
      .expectOne(r => r.url === '/api/market/courses/C2/goals' && r.params.get('page') === '0')
      .flush({ content: [], page: { size: 12, number: 0, totalElements: 0, totalPages: 0 } });
    await settle();
  });

  it('resets page to 0 when status filter changes', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 25, totalPages: 3 },
      });
    await settle();

    fixture.componentInstance.page.set(2);
    expect(fixture.componentInstance.page()).toBe(2);

    fixture.componentInstance.onStatusChange('OPEN');
    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.selectedStatus()).toBe('OPEN');
  });

  it('reconciles pagination when last item on page > 0 is discarded', async () => {
    await renderAs('PROFESSOR');
    const req0 = http.expectOne(r => r.url === GOALS_BASE_URL);
    req0.flush({
      content: sampleGoals,
      page: { size: 12, number: 0, totalElements: 13, totalPages: 2 },
    });
    await settle();

    fixture.componentInstance.page.set(1);
    fixture.detectChanges();

    const req1 = http.expectOne(r => r.url === GOALS_BASE_URL);
    expect(req1.request.params.get('page')).toBe('1');
    req1.flush({
      content: [sampleGoals[1]],
      page: { size: 12, number: 1, totalElements: 13, totalPages: 2 },
    });
    await settle();

    expect(fixture.componentInstance.goals().length).toBe(1);
    expect(fixture.componentInstance.page()).toBe(1);

    fixture.componentInstance.openDiscardModal(11);
    fixture.detectChanges();

    fixture.componentInstance.confirmDiscard();
    fixture.detectChanges();

    const discardReq = http.expectOne(`${GOALS_BASE_URL}/11`);
    discardReq.flush(null);
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);

    const reloadReq = http.expectOne(r => r.url === GOALS_BASE_URL);
    expect(reloadReq.request.params.get('page')).toBe('0');
    reloadReq.flush({
      content: [sampleGoals[0]],
      page: { size: 12, number: 0, totalElements: 12, totalPages: 1 },
    });
    await settle();
  });

  it('renders filtered empty state with clear filters button when active status has no goals', async () => {
    await renderAs('PROFESSOR');
    http
      .expectOne(r => r.url === GOALS_BASE_URL)
      .flush({
        content: sampleGoals,
        page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
      });
    await settle();

    fixture.componentInstance.onStatusChange('DRAFT');
    fixture.detectChanges();

    const req = http.expectOne(r => r.url === GOALS_BASE_URL && r.params.get('status') === 'DRAFT');
    req.flush({
      content: [],
      page: { size: 12, number: 0, totalElements: 0, totalPages: 0 },
    });
    await settle();

    expect(text()).toContain('No hay metas con el estado seleccionado');
    const clearBtn = buttonNamed('Limpiar filtros');
    expect(clearBtn).toBeDefined();

    clearBtn?.click();
    fixture.detectChanges();

    const allReq = http.expectOne(r => r.url === GOALS_BASE_URL);
    allReq.flush({
      content: sampleGoals,
      page: { size: 12, number: 0, totalElements: 2, totalPages: 1 },
    });
    await settle();

    expect(fixture.componentInstance.selectedStatus()).toBe('ALL');
  });
});
