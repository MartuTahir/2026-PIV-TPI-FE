import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { toMarketDateTime } from '../../data-access/goal-closes-at';
import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { AuctionsManagePageComponent } from './auctions-manage-page.component';

const BASE = '/api/market/courses/C1/auctions';
const VIEW_KEY = 'tpi.view.marketplace.auctions';

const SHIELD_LOT = {
  template_id: 'shield',
  item_type: 'SHIELD',
  name: 'Escudo del final',
  configuration: { charges: 2, applicable_challenges: 'THEORETICAL_ONLY' },
};

const OPEN = [
  {
    id: 'open-1',
    status: 'OPEN',
    mode: 'VISIBLE',
    version: 4,
    lot: SHIELD_LOT,
    base_amount: 120,
    min_increment: 10,
    final_phase_minutes: 30,
    ends_at: '2026-10-21T18:00:00',
    best_bid: 260,
    in_final_phase: false,
  },
];

const DRAFTS = {
  content: [
    {
      id: 'draft-1',
      status: 'DRAFT',
      mode: 'BLIND',
      version: 1,
      lot: {
        template_id: 'boost_xp',
        item_type: 'BOOST_XP',
        name: 'Turbo de XP',
        configuration: { multiplier: 1.5, boost_mode: 'TTL', duration_minutes: 1440 },
      },
      duration_minutes: 1440,
    },
    {
      id: 'scheduled-1',
      status: 'SCHEDULED',
      mode: 'VISIBLE',
      version: 2,
      lot: { ...SHIELD_LOT, name: 'Escudo rúnico x3' },
      base_amount: 200,
      scheduled_start_at: '2026-10-28T09:00:00',
      duration_minutes: 10080,
    },
  ],
  page: { size: 100, number: 0, total_elements: 2, total_pages: 1 },
};

const HISTORY = {
  content: [
    {
      id: 'closed-1',
      status: 'CLOSED',
      mode: 'VISIBLE',
      version: 9,
      lot: { ...SHIELD_LOT, name: 'Escudo de laboratorio' },
      ends_at: '2026-10-15T18:00:00',
      best_bid: 310,
    },
  ],
  page: { size: 100, number: 0, total_elements: 1, total_pages: 1 },
};

describe('AuctionsManagePageComponent', () => {
  let fixture: ComponentFixture<AuctionsManagePageComponent>;
  let http: HttpTestingController;
  const readOnly = signal(false);
  const contextFailed = signal(false);
  const retryCourse = vi.fn();

  function element(): HTMLElement {
    return elementOf(fixture);
  }

  function text(): string {
    return textOf(fixture);
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function render(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [AuctionsManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        courseMarketContextDouble(signal(false), {
          readOnly,
          failed: contextFailed,
          retry: retryCourse,
        }),
      ],
    }).compileComponents();
    TestBed.inject(TokenStoreService).setFromMe(meWithRole('PROFESSOR'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuctionsManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
    TestBed.tick();
  }

  /** Answers the three lists the page reads: open, drafts and scheduled, ended. */
  async function answer(
    open: object = OPEN,
    drafts: object = DRAFTS,
    history: { body: object; status?: number } = { body: HISTORY },
  ): Promise<void> {
    http.expectOne(BASE).flush(open);
    http.expectOne(r => r.url === `${BASE}/drafts`).flush(drafts);
    http
      .expectOne(r => r.url === `${BASE}/history`)
      .flush(history.body, {
        status: history.status ?? 200,
        statusText: history.status ? 'Error' : 'OK',
      });
    await settle();
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
      readOnly.set(false);
      contextFailed.set(false);
      retryCourse.mockClear();
      localStorage.removeItem(VIEW_KEY);
    }
  });

  /** Answers the lists the page reads again after an action. */
  function flushReloads(): void {
    http.expectOne(BASE).flush(OPEN);
    http.expectOne(r => r.url === `${BASE}/drafts`).flush(DRAFTS);
    http.expectOne(r => r.url === `${BASE}/history`).flush(HISTORY);
  }

  function cards(): HTMLElement[] {
    return Array.from(element().querySelectorAll<HTMLElement>('app-auction-card'));
  }

  function rows(): HTMLElement[] {
    return Array.from(element().querySelectorAll<HTMLElement>('app-auction-row'));
  }

  function rowOf(name: string): HTMLElement {
    const row = rows().find(candidate => candidate.textContent?.includes(name));
    if (!row) throw new Error(`No row for ${name}`);
    return row;
  }

  function names(): string[] {
    return cards().map(card => card.querySelector('h2')?.textContent?.trim() ?? '');
  }

  /** The chips of the filter named `label`; the filters popover is opened to reach them. */
  function filterChips(label: string): HTMLButtonElement[] {
    const frame = fixture.debugElement.query(By.directive(ManageMarketFrameComponent));
    (frame.componentInstance as ManageMarketFrameComponent).filtersOpen.set(true);
    fixture.detectChanges();
    const group = Array.from(
      document.body.querySelectorAll<HTMLElement>('.filters-panel [role="group"]'),
    ).find(candidate => candidate.getAttribute('aria-label') === label);
    if (!group) throw new Error(`No ${label} filter`);
    return Array.from(group.querySelectorAll<HTMLButtonElement>('button'));
  }

  /** Visible chip labels of the filter named `label`. */
  function filterLabels(label: string): string[] {
    return filterChips(label).map(
      chip => chip.textContent?.replace(/[ \t\r\n]+/g, ' ').trim() ?? '',
    );
  }

  /** Presses the chip whose label starts with `option` in the filter named `label`. */
  function pickFilter(label: string, option: string): void {
    const chip = filterChips(label).find(candidate =>
      candidate.textContent?.trim().startsWith(option),
    );
    if (!chip) throw new Error(`No ${option} option in ${label}`);
    chip.click();
    fixture.detectChanges();
  }

  function buttonNamed(label: string, root: ParentNode = element()): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      button => button.textContent?.trim() === label,
    );
  }

  function cardOf(name: string): HTMLElement {
    const card = cards().find(candidate => candidate.textContent?.includes(name));
    if (!card) throw new Error(`No card for ${name}`);
    return card;
  }

  it('sits under the market header with Subastas current and a link to create one', async () => {
    await render();
    await answer();

    expect(
      element().querySelector('app-manage-market-header a[aria-current="page"]')?.textContent,
    ).toContain('Subastas');
    const create = Array.from(element().querySelectorAll('a')).find(
      link => link.textContent?.trim() === 'Nueva subasta',
    );
    expect(create?.getAttribute('href')).toBe('/courses/C1/market/auctions/new');
    expect(
      element().querySelector('generic-view-toggle [role="group"]')?.getAttribute('aria-label'),
    ).toBe('Vista de las subastas');
  });

  it('counts the filters of the popover on its button, not the search, and clears only them', async () => {
    await render();
    await answer();
    const page = fixture.componentInstance;
    const badge = (): string | undefined =>
      element().querySelector('.filters-trigger generic-badge')?.textContent?.trim();

    page.searchQuery.set('turbo');
    fixture.detectChanges();
    expect(badge()).toBeUndefined();

    pickFilter('Modalidad', 'Puja ciega');
    expect(badge()).toBe('1');

    page.clearPanelFilters();
    fixture.detectChanges();
    expect(badge()).toBeUndefined();
    expect(page.searchQuery()).toBe('turbo');
  });

  it('lists open, scheduled, draft and ended auctions, next to open or close first', async () => {
    await render();
    await answer();

    expect(names()).toEqual([
      'Escudo del final',
      'Escudo rúnico x3',
      'Turbo de XP',
      'Escudo de laboratorio',
    ]);
    expect(element().querySelector('p.count[role="status"]')?.textContent?.trim()).toBe(
      '4 subastas',
    );
    expect(filterLabels('Estado')).toEqual([
      'Todas (4)',
      'En curso (1)',
      'Programadas (1)',
      'Borradores (1)',
      'Finalizadas (1)',
      'Canceladas (0)',
    ]);
    expect(filterLabels('Modalidad')).toEqual(['Todas (4)', 'Puja visible (3)', 'Puja ciega (1)']);
    // A blind auction never shows its bids; a visible one shows the best.
    expect(cardOf('Turbo de XP').textContent).toContain('Oculta hasta el cierre');
    expect(cardOf('Escudo del final').textContent).toContain('260');
    expect(cardOf('Escudo de laboratorio').textContent).toContain('Oferta ganadora');
  });

  it('filters by state group, bidding mode and lot name', async () => {
    await render();
    await answer();
    const page = fixture.componentInstance;

    page.statusFilter.set('ENDED');
    fixture.detectChanges();
    expect(names()).toEqual(['Escudo de laboratorio']);

    page.statusFilter.set('ALL');
    page.modeFilter.set('BLIND');
    fixture.detectChanges();
    expect(names()).toEqual(['Turbo de XP']);

    page.modeFilter.set('ALL');
    page.searchQuery.set('  RUNICO ');
    fixture.detectChanges();
    expect(names()).toEqual(['Escudo rúnico x3']);

    page.searchQuery.set('nada');
    fixture.detectChanges();
    expect(text()).toContain('No hay subastas con esos filtros');
  });

  it('keeps the list when the ended auctions cannot be read yet, and says so', async () => {
    await render();
    await answer(OPEN, DRAFTS, { body: {}, status: 404 });

    expect(names().length).toBe(3);
    expect(text()).toContain('Todavía no podemos mostrar las subastas finalizadas');
    // Without the history, the ended and cancelled filters would always be empty.
    expect(fixture.componentInstance.statusOptions().map(option => option.value)).toEqual([
      'ALL',
      'OPEN',
      'SCHEDULED',
      'DRAFT',
    ]);
  });

  it('offers the ended and cancelled filters when the history answers', async () => {
    await render();
    await answer();

    expect(fixture.componentInstance.statusOptions().map(option => option.value)).toEqual([
      'ALL',
      'OPEN',
      'SCHEDULED',
      'DRAFT',
      'ENDED',
      'CANCELLED',
    ]);
  });

  it('shows the error state when the open auctions fail, and retries', async () => {
    await render();
    http.expectOne(BASE).flush({}, { status: 500, statusText: 'Error' });
    http.expectOne(r => r.url === `${BASE}/drafts`).flush(DRAFTS);
    http.expectOne(r => r.url === `${BASE}/history`).flush(HISTORY);
    await settle();

    expect(element().querySelector('app-error-state')).not.toBeNull();
    expect(text()).toContain('No pudimos cargar las subastas');
    buttonNamed('Reintentar')?.click();
    TestBed.tick();
    flushReloads();
    await settle();
    expect(element().querySelector('app-error-state')).toBeNull();
  });

  it('invites to create the first auction when there is none', async () => {
    await render();
    await answer([], { ...DRAFTS, content: [] }, { body: { ...HISTORY, content: [] } });

    expect(text()).toContain('Todavía no hay subastas');
    const first = Array.from(element().querySelectorAll('a')).find(
      link => link.textContent?.trim() === 'Crear la primera subasta',
    );
    expect(first?.getAttribute('href')).toBe('/courses/C1/market/auctions/new');
  });

  /** Opens the page in the cards or the list view, as remembered from a previous visit. */
  function rememberView(view: 'cards' | 'list'): void {
    localStorage.setItem(VIEW_KEY, view);
  }

  /** The card or the row of the auction `name`, whichever view is shown. */
  function itemOf(name: string): HTMLElement {
    const item = Array.from(
      element().querySelectorAll<HTMLElement>('app-auction-card, app-auction-row'),
    ).find(candidate => candidate.textContent?.includes(name));
    if (!item) throw new Error(`No auction ${name}`);
    return item;
  }

  it.each(['cards', 'list'] as const)(
    'offers "Abrir ahora" next to "Programar" for a draft in the %s view',
    async view => {
      rememberView(view);
      await render();
      await answer();

      const draft = itemOf('Turbo de XP');
      expect(buttonNamed('Abrir ahora', draft)).toBeDefined();
      expect(buttonNamed('Programar', draft)).toBeDefined();
      expect(buttonNamed('Abrir ahora', itemOf('Escudo rúnico x3'))).toBeUndefined();
    },
  );

  it('opens a draft right away only after the confirmation, sending its version', async () => {
    await render();
    await answer();

    buttonNamed('Abrir ahora', cardOf('Turbo de XP'))?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.openNowOpen()).toBe(true);
    expect(text()).toContain('¿Abrir la subasta ahora?');
    http.expectNone(`${BASE}/draft-1/open`);

    fixture.componentInstance.confirmOpenNow();
    const request = http.expectOne(`${BASE}/draft-1/open`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ version: 1 });
    expect(cardOf('Turbo de XP').hasAttribute('data-celebrate')).toBe(false);
    request.flush({ id: 'draft-1', status: 'OPEN', mode: 'BLIND', version: 2 });
    fixture.detectChanges();
    expect(cardOf('Turbo de XP').getAttribute('data-celebrate')).toBe('true');
    TestBed.tick();
    flushReloads();
    await settle();
  });

  it('cancels a scheduled auction only after the destructive confirmation', async () => {
    await render();
    await answer();

    buttonNamed('Cancelar subasta', cardOf('Escudo rúnico x3'))?.click();
    fixture.detectChanges();
    expect(text()).toContain('¿Cancelar la subasta?');

    fixture.componentInstance.confirmCancel();
    const request = http.expectOne(`${BASE}/scheduled-1/cancel`);
    expect(request.request.body).toEqual({ version: 2 });
    request.flush({ id: 'scheduled-1', status: 'CANCELLED', mode: 'VISIBLE', version: 3 });
    TestBed.tick();
    flushReloads();
    await settle();
  });

  /** The drafts as the list may answer them: the scheduled one comes without its version. */
  const DRAFTS_WITHOUT_VERSION = {
    ...DRAFTS,
    content: DRAFTS.content.map(item =>
      item.id === 'scheduled-1' ? { ...item, version: undefined } : item,
    ),
  };

  it('reads the version from the auction before cancelling a list copy that lacks it', async () => {
    await render();
    await answer(OPEN, DRAFTS_WITHOUT_VERSION);

    buttonNamed('Cancelar subasta', cardOf('Escudo rúnico x3'))?.click();
    fixture.detectChanges();
    fixture.componentInstance.confirmCancel();

    const read = http.expectOne(`${BASE}/scheduled-1`);
    expect(read.request.method).toBe('GET');
    http.expectNone(`${BASE}/scheduled-1/cancel`);
    read.flush({ id: 'scheduled-1', status: 'SCHEDULED', mode: 'VISIBLE', version: 7 });

    const request = http.expectOne(`${BASE}/scheduled-1/cancel`);
    expect(request.request.body).toEqual({ version: 7 });
    request.flush({ id: 'scheduled-1', status: 'CANCELLED', mode: 'VISIBLE', version: 8 });
    TestBed.tick();
    flushReloads();
    await settle();
  });

  it('never sends a version of 0 when the auction cannot be read', async () => {
    await render();
    await answer(OPEN, DRAFTS_WITHOUT_VERSION);
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');

    buttonNamed('Cancelar subasta', cardOf('Escudo rúnico x3'))?.click();
    fixture.detectChanges();
    fixture.componentInstance.confirmCancel();
    http
      .expectOne(`${BASE}/scheduled-1`)
      .flush({}, { status: 500, statusText: 'Internal Server Error' });
    TestBed.tick();

    expect(error).toHaveBeenCalled();
    http.expectNone(`${BASE}/scheduled-1/cancel`);
    expect(fixture.componentInstance.busyId()).toBeNull();
  });

  it('offers the schedule dialog the current local minute, read again on every open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 9, 22, 23, 30, 15));
      await render();
      await answer();
      const page = fixture.componentInstance;

      buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
      fixture.detectChanges();
      expect(page.minStart()).toBe('2026-10-22T23:30');

      page.scheduleOpen.set(false);
      vi.setSystemTime(new Date(2026, 9, 23, 0, 5, 0));
      buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
      fixture.detectChanges();
      expect(page.minStart()).toBe('2026-10-23T00:05');
    } finally {
      vi.useRealTimers();
    }
  });

  it('suggests an opening today, ten minutes ahead on the next time option, on every open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 9, 22, 14, 31, 15));
      await render();
      await answer();
      const page = fixture.componentInstance;

      buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
      fixture.detectChanges();
      expect(page.scheduleAt()).toBe('2026-10-22T14:45');
      expect(page.scheduleError()).toBe('');

      // A changed opening does not carry over: the next open suggests again from its own now.
      page.scheduleAt.set('2026-10-28T09:00');
      page.scheduleOpen.set(false);
      vi.setSystemTime(new Date(2026, 9, 22, 15, 0, 0));
      buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
      fixture.detectChanges();
      expect(page.scheduleAt()).toBe('2026-10-22T15:10');
    } finally {
      vi.useRealTimers();
    }
  });

  it('schedules a draft with the chosen opening', async () => {
    await render();
    await answer();

    buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page.scheduleOpen()).toBe(true);

    // Emptied by the professor, the opening is asked for instead of sent.
    page.scheduleAt.set('');
    page.confirmSchedule();
    fixture.detectChanges();
    expect(text()).toContain('Elegí la fecha y la hora de apertura.');
    http.expectNone(`${BASE}/draft-1/schedule`);

    page.scheduleAt.set('2026-10-28T09:00');
    page.confirmSchedule();
    const request = http.expectOne(`${BASE}/draft-1/schedule`);
    expect(request.request.body).toEqual({
      scheduled_start_at: toMarketDateTime('2026-10-28T09:00'),
      version: 1,
    });
    request.flush({ id: 'draft-1', status: 'SCHEDULED', mode: 'BLIND', version: 2 });
    expect(page.celebration.active().has('draft-1')).toBe(true);
    TestBed.tick();
    flushReloads();
    await settle();
  });

  it('keeps the schedule dialog open with the chosen date when scheduling fails', async () => {
    await render();
    await answer();
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');

    buttonNamed('Programar', cardOf('Turbo de XP'))?.click();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.scheduleAt.set('2026-10-28T09:00');
    page.confirmSchedule();
    http
      .expectOne(`${BASE}/draft-1/schedule`)
      .flush({}, { status: 500, statusText: 'Internal Server Error' });
    TestBed.tick();
    fixture.detectChanges();

    expect(page.scheduleOpen()).toBe(true);
    expect(page.scheduleAt()).toBe('2026-10-28T09:00');
    expect(page.busyId()).toBeNull();
    // One message, inside the dialog, instead of a toast.
    expect(page.celebration.active().size).toBe(0);
    expect(page.scheduleFailure()).toBeTruthy();
    expect(error).not.toHaveBeenCalled();

    // A second try goes out for the same auction.
    page.confirmSchedule();
    expect(page.scheduleFailure()).toBeNull();
    http
      .expectOne(`${BASE}/draft-1/schedule`)
      .flush({ id: 'draft-1', status: 'SCHEDULED', mode: 'BLIND', version: 2 });
    TestBed.tick();
    expect(page.scheduleOpen()).toBe(false);
    flushReloads();
    await settle();
  });

  it.each(['cards', 'list'] as const)(
    'offers no actions to a read-only professor in the %s view',
    async view => {
      rememberView(view);
      readOnly.set(true);
      await render();
      await answer();

      expect(itemOf('Escudo rúnico x3')).toBeDefined();
      expect(buttonNamed('Programar')).toBeUndefined();
      expect(buttonNamed('Cancelar subasta')).toBeUndefined();
      expect(
        Array.from(element().querySelectorAll('a')).some(
          link => link.textContent?.trim() === 'Nueva subasta',
        ),
      ).toBe(false);
    },
  );

  it('says why the actions are missing when the course lookup failed, and retries it', async () => {
    readOnly.set(true);
    contextFailed.set(true);
    await render();
    await answer();

    expect(text()).toContain('No pudimos cargar el curso');
    expect(text()).toContain('Sin eso no sabemos si podés crear o editar subastas acá.');
    buttonNamed('Reintentar', element().querySelector('.course-failed') ?? element())?.click();
    expect(retryCourse).toHaveBeenCalledTimes(1);
  });

  it('shows no lookup failure while the course answers', async () => {
    await render();
    await answer();

    expect(text()).not.toContain('No pudimos cargar el curso');
  });

  describe('view', () => {
    beforeEach(() => localStorage.removeItem(VIEW_KEY));
    afterEach(() => localStorage.removeItem(VIEW_KEY));

    it('remembers the view chosen with the toggle for the next visit', async () => {
      await render();
      await answer();

      buttonNamed('Lista')?.click();
      fixture.detectChanges();

      expect(rows().length).toBe(4);
      expect(localStorage.getItem(VIEW_KEY)).toBe('list');
    });

    it('opens in the view remembered from a previous visit', async () => {
      localStorage.setItem(VIEW_KEY, 'list');
      await render();
      await answer();

      expect(rows().length).toBe(4);
      expect(cards()).toEqual([]);
    });

    it('lists the same auctions as rows, in the same order, with no table', async () => {
      localStorage.setItem(VIEW_KEY, 'list');
      await render();
      await answer();

      const list = element().querySelector('ul.auctions-list');
      expect(list?.getAttribute('aria-label')).toBe('Subastas');
      expect(element().querySelector('generic-table')).toBeNull();
      expect(rows().map(row => row.querySelector('h2')?.textContent?.trim())).toEqual([
        'Escudo del final',
        'Escudo rúnico x3',
        'Turbo de XP',
        'Escudo de laboratorio',
      ]);
      expect(rowOf('Escudo de laboratorio').textContent).toContain('Oferta ganadora');
    });

    it('cancels from a row through the same destructive confirmation as the card', async () => {
      localStorage.setItem(VIEW_KEY, 'list');
      await render();
      await answer();

      buttonNamed('Cancelar subasta', rowOf('Escudo rúnico x3'))?.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.cancelOpen()).toBe(true);
      expect(text()).toContain('¿Cancelar la subasta?');

      fixture.componentInstance.confirmCancel();
      const request = http.expectOne(`${BASE}/scheduled-1/cancel`);
      expect(request.request.body).toEqual({ version: 2 });
      request.flush({ id: 'scheduled-1', status: 'CANCELLED', mode: 'VISIBLE', version: 3 });
      TestBed.tick();
      flushReloads();
      await settle();
    });

    it('schedules a draft from its row', async () => {
      localStorage.setItem(VIEW_KEY, 'list');
      await render();
      await answer();

      buttonNamed('Programar', rowOf('Turbo de XP'))?.click();
      fixture.detectChanges();

      expect(fixture.componentInstance.scheduleOpen()).toBe(true);
      expect(fixture.componentInstance.target()?.id).toBe('draft-1');
    });

    it('shows one card skeleton per auction of a page while loading', async () => {
      await render();

      expect(element().querySelectorAll('[aria-busy="true"] .tpi-skeleton-card').length).toBe(8);
      await answer();
    });

    it('shows one row skeleton per auction of a page while loading in the list view', async () => {
      localStorage.setItem(VIEW_KEY, 'list');
      await render();

      expect(element().querySelectorAll('[aria-busy="true"] generic-skeleton').length).toBe(8);
      expect(element().querySelector('.tpi-skeleton-card')).toBeNull();
      await answer();
    });
  });
});
