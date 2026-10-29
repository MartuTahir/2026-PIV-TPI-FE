import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestOfferOption } from '../../data-access/chest-prize-offers';
import { ChestRequest, ChestResponse } from '../../data-access/chest.models';
import { ChestFormComponent } from './chest-form.component';

/** Prize picker of the chest form: which offers it lists and how (US-14145 task 14146). */
describe('ChestFormComponent prize offers', () => {
  let component: ChestFormComponent;
  let fixture: ComponentFixture<ChestFormComponent>;

  const option = (overrides: Partial<ChestOfferOption> & { id: number }): ChestOfferOption => ({
    name: `Oferta ${overrides.id}`,
    coinPrice: 50,
    itemType: 'SHIELD',
    state: 'ACTIVE',
    soldOut: false,
    blockedReason: null,
    ...overrides,
  });

  const SHIELD = option({ id: 1, name: 'Escudo' });
  const PAUSED = option({ id: 2, name: 'Vida', itemType: 'LIFE', state: 'INACTIVE' });
  const EXPIRED_SOLD_OUT = option({ id: 3, name: 'Escudo viejo', state: 'EXPIRED', soldOut: true });
  const TTL = option({ id: 4, name: 'Boost XP', itemType: 'BOOST_XP', blockedReason: 'TTL_BOOST' });
  const INCOMPLETE = option({
    id: 5,
    name: 'Vida rota',
    itemType: 'LIFE',
    blockedReason: 'INCOMPLETE',
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const offerSelects = (): HTMLSelectElement[] =>
    Array.from(host().querySelectorAll<HTMLSelectElement>('.offer-col select'));
  const optionsOf = (select: HTMLSelectElement): HTMLOptionElement[] =>
    Array.from(select.querySelectorAll('option')).filter(o => o.value !== '');

  function render(offers: readonly ChestOfferOption[], chest?: Partial<ChestResponse>): void {
    fixture.componentRef.setInput('availableOffers', offers);
    if (chest) fixture.componentRef.setInput('initialChest', savedChest(chest));
    fixture.detectChanges();
  }

  function savedChest(overrides: Partial<ChestResponse>): ChestResponse {
    return {
      chestId: 10,
      courseId: 'course-1',
      name: 'Cofre',
      coinPrice: 100,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [],
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 1,
      ...overrides,
    };
  }

  function savedPrize(
    sourceOfferId: number,
    name: string,
    copy: Partial<ChestResponse['prizes'][number]> = {},
  ): ChestResponse['prizes'][number] {
    return {
      prizeId: sourceOfferId,
      rewardKind: 'ITEM',
      position: 0,
      rarity: 'COMMON',
      suggestedRarity: 'COMMON',
      probability: 100,
      sourceOfferId,
      itemValue: 50,
      itemType: 'SHIELD',
      name,
      ...copy,
    };
  }
  const TTL_COPY = { itemType: 'BOOST_XP', boostMode: 'TTL', durationMinutes: 60 } as const;
  const PER_EXAM_COPY = { itemType: 'BOOST_XP', boostMode: 'PER_EXAM', attempts: 1 } as const;

  function addPrize(): void {
    (component as unknown as { addPrize: () => void }).addPrize();
    fixture.detectChanges();
  }

  function pick(index: number, offerId: number): void {
    const prize = component.prizes()[index];
    (
      component as unknown as { onOfferSelected: (p: typeof prize, id: string) => void }
    ).onOfferSelected(prize, String(offerId));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestFormComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('createOfferLink', ['/courses', 'course-1', 'market', 'publish']);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('lists the offers that cannot be prizes apart, disabled and with their reason (BDD 2)', () => {
    render([SHIELD, TTL, INCOMPLETE]);
    addPrize();

    const [select] = offerSelects();
    const groups = Array.from(select.querySelectorAll('optgroup'));
    expect(groups.map(g => g.label)).toEqual(['Se pueden elegir', 'No se pueden elegir']);
    expect(Array.from(groups[0].querySelectorAll('option')).map(o => o.disabled)).toEqual([false]);

    const blocked = Array.from(groups[1].querySelectorAll('option'));
    expect(blocked.map(o => o.textContent?.trim())).toEqual([
      'Boost XP (50 monedas) — no disponible: boost por tiempo',
      'Vida rota (50 monedas) — no disponible: configuración incompleta',
    ]);
    expect(blocked.every(o => o.disabled)).toBe(true);
  });

  it('keeps a flat list when every offer can be a prize, marking paused, expired and sold-out ones', () => {
    render([SHIELD, PAUSED, EXPIRED_SOLD_OUT]);
    addPrize();

    const [select] = offerSelects();
    expect(select.querySelector('optgroup')).toBeNull();
    expect(optionsOf(select).map(o => o.textContent?.trim())).toEqual([
      'Escudo (50 monedas)',
      'Vida (50 monedas) · pausada',
      'Escudo viejo (50 monedas) · vencida, agotada',
    ]);
    expect(optionsOf(select).some(o => o.disabled)).toBe(false);
  });

  it('lets the professor pick a paused, expired or sold-out offer and save it', () => {
    render([SHIELD, PAUSED, EXPIRED_SOLD_OUT]);
    component.name.set('Cofre');
    component.coinPrice.set(100);
    addPrize();
    pick(0, PAUSED.id);
    addPrize();
    pick(1, EXPIRED_SOLD_OUT.id);

    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();

    expect(emitted[0].prizes.map(p => p.sourceOfferId)).toEqual([2, 3]);
  });

  it('explains when no offer can be a prize and links to creating one', () => {
    render([TTL, INCOMPLETE]);

    const notice = host().querySelector('.empty-offers-notice')!;
    expect(notice.textContent).toContain('Ninguna oferta del curso se puede dar como premio');
    const link = notice.querySelector<HTMLAnchorElement>('a')!;
    expect(link.textContent?.trim()).toBe('Crear una oferta');
    expect(link.getAttribute('href')).toBe('/courses/course-1/market/publish');
    expect(
      host().querySelector<HTMLButtonElement>('.section-header-row generic-button button')
        ?.disabled,
    ).toBe(true);
  });

  it('keeps the empty-catalog text when the course has no offers at all', () => {
    render([]);

    const notice = host().querySelector('.empty-offers-notice')!;
    expect(notice.textContent).toContain('No hay ofertas de equipamiento o vida disponibles');
    expect(notice.querySelector('a')).not.toBeNull();
  });

  it('keeps a saved prize by its saved copy when its offer can no longer be picked', () => {
    // The offer became a boost by duration after the copy: tpi-market keeps the PER_EXAM copy.
    render([SHIELD, TTL, INCOMPLETE], {
      prizes: [savedPrize(TTL.id, 'Boost XP', PER_EXAM_COPY), savedPrize(INCOMPLETE.id, 'Vida')],
    });

    const selects = offerSelects();
    expect(selects.map(s => s.value)).toEqual([String(TTL.id), String(INCOMPLETE.id)]);
    expect(selects.map(s => s.selectedOptions[0].textContent?.trim())).toEqual([
      'Boost XP — se mantiene la copia guardada',
      'Vida — se mantiene la copia guardada',
    ]);
    expect(selects.every(s => s.selectedOptions[0].disabled)).toBe(true);
    expect(selects.every(s => s.getAttribute('aria-invalid') !== 'true')).toBe(true);

    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted[0].prizes.map(p => p.sourceOfferId)).toEqual([TTL.id, INCOMPLETE.id]);
  });

  it('keeps a saved prize whose offer left the catalog under its saved name, without an error', () => {
    render([SHIELD], { prizes: [savedPrize(99, 'Escudo borrado')] });

    const [select] = offerSelects();
    expect(select.value).toBe('99');
    const kept = optionsOf(select).find(o => o.value === '99')!;
    expect(kept.textContent?.trim()).toBe('Escudo borrado — se mantiene la copia guardada');
    expect(kept.disabled).toBe(true);
    expect(select.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('flags a saved copy of a boost by duration and blocks the save until it is replaced', () => {
    // A TTL copy is only possible while the flag was on; the offer itself may look fine today.
    render([SHIELD, option({ id: 6, name: 'Boost hoy por examen', itemType: 'BOOST_XP' })], {
      prizes: [
        savedPrize(6, 'Boost por tiempo', TTL_COPY),
        savedPrize(99, 'TTL borrado', TTL_COPY),
      ],
    });

    const selects = offerSelects();
    expect(selects.map(s => s.value)).toEqual(['6', '99']);
    expect(selects.map(s => s.getAttribute('aria-invalid'))).toEqual(['true', 'true']);
    expect(host().querySelector('.offer-col')?.textContent).toContain(
      'Esta oferta no se puede dar como premio (boost por tiempo). Elegí otra.',
    );
    expect(
      optionsOf(selects[1])
        .find(o => o.value === '99')
        ?.textContent?.trim(),
    ).toBe('TTL borrado — no disponible: boost por tiempo');

    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted).toEqual([]);

    pick(0, SHIELD.id);
    (component as unknown as { removePrize: (id: number) => void }).removePrize(
      component.prizes()[1].id,
    );
    fixture.detectChanges();
    component.onSubmit();
    expect(emitted[0].prizes.map(p => p.sourceOfferId)).toEqual([SHIELD.id]);
  });

  for (const status of ['PUBLISHED', 'DEACTIVATED'] as const) {
    it(`shows a frozen ${status} prize without an error: its prizes cannot change`, () => {
      render([SHIELD, TTL], {
        status,
        prizes: [savedPrize(TTL.id, 'Boost XP', TTL_COPY), savedPrize(99, 'Escudo borrado')],
      });

      const selects = offerSelects();
      expect(selects.map(s => s.value)).toEqual([String(TTL.id), '99']);
      expect(selects.every(s => s.getAttribute('aria-invalid') !== 'true')).toBe(true);
      expect(host().querySelector('.empty-offers-notice')).toBeNull();
    });
  }

  it('puts a refused prize on its own row, counting only the prizes sent, with its own text', () => {
    render([SHIELD, PAUSED]);
    component.name.set('Cofre');
    component.coinPrice.set(100);
    addPrize();
    pick(0, SHIELD.id);
    addPrize(); // left empty: it is not sent
    addPrize();
    pick(2, PAUSED.id);

    fixture.componentRef.setInput('serverErrors', {
      'prizes[1].source_offer_id': 'La oferta no existe en este curso.',
    });
    fixture.detectChanges();

    const rows = Array.from(host().querySelectorAll('.offer-col'));
    expect(rows.map(r => r.textContent?.includes('no aceptó esta oferta'))).toEqual([
      false,
      false,
      true,
    ]);
    expect(host().textContent).not.toContain('La oferta no existe en este curso.');

    pick(2, SHIELD.id);
    expect(host().textContent).not.toContain('no aceptó esta oferta');
  });
});
