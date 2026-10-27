import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { InventoryHudComponent } from './inventory-hud.component';
import { InventoryBoardComponent } from '../inventory-board/inventory-board.component';
import { LivesComponent } from '../lives/lives.component';
import { INVENTORY_SEED_IDS, inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';
import type {
  InventoryItemView,
  InventoryView,
} from '../../data-access/inventory/inventory.models';

function view(over: Partial<InventoryView> = {}): InventoryView {
  return { ...inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID), ...over };
}

/** `count` different general items the student can equip, ids `g-1`, `g-2`... */
function generalItems(count: number): InventoryItemView[] {
  return Array.from({ length: count }, (_, i) => ({
    itemInstanceId: `g-${i + 1}`,
    catalogItemId: `general-${i + 1}`,
    itemName: `General ${i + 1}`,
    itemType: 'SHIELD',
    itemEffect: 'ABSORB_FAILURE',
    applicableChallengeScope: 'ALL',
    status: 'AVAILABLE',
    maxCharges: 1,
    remainingUses: 1,
  }));
}

describe('InventoryHudComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryHudComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
  });

  function render(
    value: InventoryView,
    maxLives: number | null = null,
  ): ComponentFixture<InventoryHudComponent> {
    const fixture = TestBed.createComponent(InventoryHudComponent);
    fixture.componentRef.setInput('view', value);
    fixture.componentRef.setInput('maxLives', maxLives);
    fixture.detectChanges();
    return fixture;
  }

  function root(fixture: ComponentFixture<InventoryHudComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(fixture: ComponentFixture<InventoryHudComponent>): string {
    return root(fixture).textContent ?? '';
  }

  function sel(fixture: ComponentFixture<InventoryHudComponent>, selector: string): Element | null {
    return root(fixture).querySelector(selector);
  }

  /** Tiles of the backpack, in the order of the items. */
  function tiles(fixture: ComponentFixture<InventoryHudComponent>): HTMLButtonElement[] {
    return Array.from(
      root(fixture).querySelectorAll('app-inventory-board generic-item-tile button'),
    );
  }

  /** Tiles of the team, in the dock. */
  function teamTiles(fixture: ComponentFixture<InventoryHudComponent>): HTMLButtonElement[] {
    return Array.from(
      root(fixture).querySelectorAll('app-inventory-dock generic-item-tile button'),
    );
  }

  function equipButton(fixture: ComponentFixture<InventoryHudComponent>): HTMLButtonElement {
    const button = root(fixture).querySelector<HTMLButtonElement>(
      'app-inventory-dock .action button',
    );
    if (!button) throw new Error('the equip button was not rendered');
    return button;
  }

  // `DebugElement.componentInstance` is `any` in the Angular API, so it is narrowed
  // once here instead of on every use.
  function livesOf(fixture: ComponentFixture<InventoryHudComponent>): LivesComponent {
    const debug = fixture.debugElement.query(By.directive(LivesComponent));
    if (!debug) {
      throw new Error('app-lives was not rendered');
    }
    return debug.componentInstance as LivesComponent;
  }

  function boardOf(fixture: ComponentFixture<InventoryHudComponent>): InventoryBoardComponent {
    return fixture.debugElement.query(By.directive(InventoryBoardComponent))
      .componentInstance as InventoryBoardComponent;
  }

  function press(fixture: ComponentFixture<InventoryHudComponent>, tile: HTMLButtonElement): void {
    tile.click();
    fixture.detectChanges();
  }

  describe('lives', () => {
    it('shows the current lives over the maximum of the course, never the reserved ones', () => {
      const fixture = render(view({ currentLives: 2, reservedLives: 1, freeLives: 1 }), 5);
      // `app-lives` receives currentLives only.
      const lives = livesOf(fixture);
      expect(lives.current()).toBe(2);
      expect(lives.max()).toBe(5);
      expect(text(fixture)).toContain('2 de 5 vidas');
      expect(text(fixture)).toContain('1 disponibles');
      expect(text(fixture)).not.toContain('libres');
    });

    it('follows the maximum of the course instead of a fixed one', () => {
      const fixture = render(view({ currentLives: 3 }), 7);
      expect(livesOf(fixture).max()).toBe(7);
      expect(text(fixture)).toContain('3 de 7 vidas');
    });

    it('shows the current lives without a maximum while the maximum is unknown', () => {
      const fixture = render(view({ currentLives: 3 }), null);
      expect(livesOf(fixture).current()).toBe(3);
      const livesBlock = sel(fixture, '.lives')?.textContent ?? '';
      expect(livesBlock).toContain('3 vidas');
      expect(livesBlock).not.toContain(' de ');
    });
  });

  describe('backpack', () => {
    it('draws one tile per item that can be equipped, leaving out the spent and the unknown', () => {
      // The seed has six units: one consumed and one in a state the front does not know.
      expect(tiles(render(view()))).toHaveLength(4);
    });

    it('shows no empty state when there are items', () => {
      expect(sel(render(view()), 'generic-empty-state')).toBeNull();
    });

    it('says the student owns nothing when there are no items at all', () => {
      const fixture = render(view({ items: [] }));
      expect(sel(fixture, 'generic-empty-state')).not.toBeNull();
      expect(text(fixture)).toContain('Todavía no tenés ítems');
      expect(tiles(fixture)).toHaveLength(0);
    });

    it('says nothing can be equipped now when every item is spent or in an attempt', () => {
      const spent = generalItems(2).map(item => ({ ...item, status: 'CONSUMED' }));
      const fixture = render(view({ items: spent }));
      expect(text(fixture)).toContain('No tenés ítems para equipar ahora');
      expect(text(fixture)).not.toContain('Todavía no tenés ítems');
    });

    it('narrows the items by the search', () => {
      const fixture = render(view());
      boardOf(fixture).query.set('escudo');
      fixture.detectChanges();
      expect(tiles(fixture)).toHaveLength(1);
    });

    it('narrows the backpack by the type of challenge but not the team', () => {
      const fixture = render(view());
      boardOf(fixture).filter.set('PRACTICAL_ONLY');
      fixture.detectChanges();
      // The backpack lists a general item and the practical one...
      expect(tiles(fixture)).toHaveLength(2);
      // ...but the equipped theoretical item stays in the team, where it can be taken out.
      expect(teamTiles(fixture)).toHaveLength(1);
      expect(text(fixture)).toContain('Teóricos');
      expect(text(fixture)).toContain('Tu equipo · 1');
    });
  });

  describe('equipping', () => {
    it('starts with what is equipped as the team and the button off', () => {
      const fixture = render(view());
      expect(text(fixture)).toContain('Tu equipo · 1');
      expect(equipButton(fixture).disabled).toBe(true);
    });

    it('adds an item to the team when its tile is pressed and turns the button on', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 2');
      expect(equipButton(fixture).disabled).toBe(false);
      expect(equipButton(fixture).textContent).toContain('Equipar (2)');
    });

    it('takes an item out of the team when its tile in the team is pressed', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      expect(teamTiles(fixture)).toHaveLength(2);
      press(fixture, teamTiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 1');
      expect(equipButton(fixture).disabled).toBe(true);
    });

    it('emits the whole selection, not only the change', () => {
      const fixture = render(view());
      const emitted: (readonly string[])[] = [];
      fixture.componentInstance.equip.subscribe(ids => emitted.push(ids));
      press(fixture, tiles(fixture)[0]);
      equipButton(fixture).click();
      expect(emitted).toHaveLength(1);
      expect([...emitted[0]].sort()).toEqual(
        [INVENTORY_SEED_IDS.extraLife, INVENTORY_SEED_IDS.hint].sort(),
      );
    });

    it('can equip nothing: it saves the team once the student has taken everything out', () => {
      const fixture = render(view());
      const emitted: (readonly string[])[] = [];
      fixture.componentInstance.equip.subscribe(ids => emitted.push(ids));
      press(fixture, teamTiles(fixture)[0]);
      expect(equipButton(fixture).textContent).toContain('Guardar equipo');
      equipButton(fixture).click();
      expect(emitted).toEqual([[]]);
    });

    it('does not let the team go past what fits the backpack, and says so', () => {
      const fixture = render(view({ items: generalItems(10) }));
      for (const tile of tiles(fixture)) press(fixture, tile);
      // General units fit only in Prácticos and Teóricos: six, never the third row.
      expect(text(fixture)).toContain('Tu equipo · 6');
      expect(text(fixture)).toContain('Tu equipo está lleno');
      expect(equipButton(fixture).textContent).toContain('Equipar (6)');
    });

    it('lets a unit in again once another one is taken out', () => {
      const fixture = render(view({ items: generalItems(10) }));
      for (const tile of tiles(fixture)) press(fixture, tile);
      press(fixture, teamTiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 5');
      expect(text(fixture)).not.toContain('Tu equipo está lleno');
    });

    it('counts the equipped units that are not listed against the room left', () => {
      const items = generalItems(9);
      // Three practical units already equipped; with the type narrowed to theory they are hidden.
      const practical = ['a', 'b', 'c'].map(id => ({
        ...items[0],
        itemInstanceId: `p-${id}`,
        catalogItemId: `practical-${id}`,
        itemName: `Práctico ${id}`,
        applicableChallengeScope: 'PRACTICAL_ONLY',
        status: 'EQUIPPED',
      }));
      const fixture = render(view({ items: [...practical, ...items] }));
      boardOf(fixture).filter.set('THEORETICAL_ONLY');
      fixture.detectChanges();
      // Three general units fit beside the three practical ones (in Teóricos), the fourth does not.
      for (const tile of tiles(fixture)) press(fixture, tile);
      // The team lists the three practical ones too, so it reads six and full.
      expect(text(fixture)).toContain('Tu equipo · 6');
      expect(text(fixture)).toContain('Tu equipo está lleno');
    });

    it('can take out an equipped unit that the backpack cannot list', () => {
      const stray = {
        ...generalItems(1)[0],
        itemInstanceId: 'stray-1',
        catalogItemId: 'stray',
        itemName: 'Ítem raro',
        applicableChallengeScope: 'SOMETHING_NEW',
        status: 'EQUIPPED',
      };
      const fixture = render(view({ items: [stray, ...generalItems(1)] }));
      const emitted: (readonly string[])[] = [];
      fixture.componentInstance.equip.subscribe(ids => emitted.push(ids));
      expect(text(fixture)).toContain('Otro alcance');
      expect(text(fixture)).toContain('Tu equipo · 1');
      press(fixture, teamTiles(fixture)[0]);
      equipButton(fixture).click();
      expect(emitted).toEqual([[]]);
    });

    it('does not count an equipped unit that the backpack cannot list against the room left', () => {
      const stray = {
        ...generalItems(1)[0],
        itemInstanceId: 'stray-1',
        catalogItemId: 'stray',
        itemName: 'Ítem raro',
        applicableChallengeScope: 'SOMETHING_NEW',
        status: 'EQUIPPED',
      };
      const fixture = render(view({ items: [stray, ...generalItems(9)] }));
      for (const tile of tiles(fixture)) press(fixture, tile);
      // The team lists the stray one too, but the button and the limit count the backpack only.
      expect(text(fixture)).toContain('Tu equipo · 7');
      expect(equipButton(fixture).textContent).toContain('Equipar (6)');
    });

    it('ignores presses and the button while the data is out of date', () => {
      const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
      const emitted: (readonly string[])[] = [];
      fixture.componentInstance.equip.subscribe(ids => emitted.push(ids));
      press(fixture, tiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 1');
      expect(text(fixture)).toContain(
        'Tocá «volver a intentar» para actualizarlos y poder equipar',
      );
      expect(equipButton(fixture).disabled).toBe(true);
      expect(emitted).toHaveLength(0);
    });

    it('ignores presses and shows a saving label while the team is being saved', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();
      press(fixture, tiles(fixture)[2]);
      expect(text(fixture)).toContain('Tu equipo · 2');
      expect(equipButton(fixture).textContent).toContain('Guardando');
      expect(equipButton(fixture).disabled).toBe(true);
    });

    it('keeps what the student picked when the inventory is read again with the same equipped', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 2');
      // A retry of the read brings a new view of the same state.
      fixture.componentRef.setInput('view', view());
      fixture.detectChanges();
      expect(text(fixture)).toContain('Tu equipo · 2');
      expect(equipButton(fixture).disabled).toBe(false);
    });

    it('starts again from what is equipped when what is equipped really changes', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 2');
      // Accounting now says nothing is equipped (the equipped hint was taken out elsewhere).
      const items = view().items.map(item => ({
        ...item,
        status: item.status === 'EQUIPPED' ? 'AVAILABLE' : item.status,
      }));
      fixture.componentRef.setInput('view', view({ items }));
      fixture.detectChanges();
      expect(text(fixture)).toContain('Tu equipo · 0');
    });

    it('starts again from what is equipped when a save ends, whatever it answered', () => {
      const fixture = render(view());
      press(fixture, tiles(fixture)[0]);
      expect(text(fixture)).toContain('Tu equipo · 2');
      // The page counts the saves that ended: even one that ends as it begins is told.
      fixture.componentRef.setInput('savesEnded', 1);
      fixture.detectChanges();
      expect(text(fixture)).toContain('Tu equipo · 1');
    });

    it('tells why the last save failed', () => {
      const fixture = render(view());
      fixture.componentRef.setInput('equipError', 'accounting.inventory.saveFailed');
      fixture.detectChanges();
      expect(text(fixture)).toContain('No se pudo equipar');
      expect(text(fixture)).toContain('No pudimos guardar tu equipamiento');
    });
  });

  describe('degraded data', () => {
    it('hides the degradation notice while the data is current', () => {
      expect(sel(render(view()), 'generic-callout')).toBeNull();
    });

    it('shows the degradation notice with the backend text and the read instant', () => {
      const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
      const t = text(fixture);
      expect(sel(fixture, 'generic-callout')).not.toBeNull();
      expect(t).toContain('Datos desactualizados');
      expect(t).toContain('Accounting no respondió');
      expect(t).toContain('Última lectura');
    });

    it('says when the data was last read in words, not as the raw instant (HU-16 CA3)', () => {
      const at = '2026-10-16T15:30:00Z';
      const t = text(
        render(view({ stale: true, notice: 'Accounting no respondió', retrievedAt: at })),
      );

      expect(t).not.toContain(at);
      expect(t).toMatch(/Última lectura: 16\/10/);
    });

    it('keeps the text the backend sent when the read instant cannot be parsed', () => {
      const t = text(render(view({ stale: true, notice: null, retrievedAt: 'sin fecha' })));

      expect(t).toContain('Última lectura: sin fecha');
    });

    it('falls back to a default notice when the backend sends a stale view with no text', () => {
      const fixture = render(view({ stale: true, notice: null }));
      expect(text(fixture)).toContain('Accounting no respondió');
    });

    it('still lists the items while degraded: the last known data is shown', () => {
      const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
      expect(sel(fixture, 'generic-callout')).not.toBeNull();
      expect(tiles(fixture)).toHaveLength(4);
    });

    it('emits refresh from the degraded notice', () => {
      const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
      let refreshed = 0;
      fixture.componentInstance.refresh.subscribe(() => refreshed++);
      const button = Array.from(root(fixture).querySelectorAll('button')).find(b =>
        b.textContent?.includes('volver a intentar'),
      );
      button?.click();
      expect(refreshed).toBe(1);
    });
  });
});
