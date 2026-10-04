import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DebugElement } from '@angular/core';

import { InventoryHudComponent } from './inventory-hud.component';
import { InventoryItemCardComponent } from '../inventory-item-card/inventory-item-card.component';
import { LivesComponent } from '../lives/lives.component';
import {
  INVENTORY_SEED_IDS,
  MAX_LIVES,
  inventorySeed,
} from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';
import type { InventoryView } from '../../data-access/inventory/inventory.models';

function view(over: Partial<InventoryView> = {}): InventoryView {
  return { ...inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID), ...over };
}

describe('InventoryHudComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryHudComponent],
    }).compileComponents();
  });

  function render(value: InventoryView): ComponentFixture<InventoryHudComponent> {
    const fixture = TestBed.createComponent(InventoryHudComponent);
    fixture.componentRef.setInput('view', value);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<InventoryHudComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function sel(fixture: ComponentFixture<InventoryHudComponent>, selector: string) {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  // `DebugElement.componentInstance` is `any` in the Angular API, so it is narrowed
  // once here instead of on every use.
  function cardsOf(fixture: ComponentFixture<InventoryHudComponent>): InventoryItemCardComponent[] {
    return fixture.debugElement
      .queryAll(By.directive(InventoryItemCardComponent))
      .map(c => c.componentInstance as InventoryItemCardComponent);
  }

  function livesOf(fixture: ComponentFixture<InventoryHudComponent>): LivesComponent {
    const debug = fixture.debugElement.query(By.directive(LivesComponent));
    if (!debug) {
      throw new Error('app-lives was not rendered');
    }
    return debug.componentInstance as LivesComponent;
  }

  // Reading a card's inputs goes through `cardsOf`; firing one of its outputs still
  // needs the `DebugElement`, because that is what owns the template binding.
  function cardDebugOf(
    fixture: ComponentFixture<InventoryHudComponent>,
    itemInstanceId: string,
  ): DebugElement {
    const debug = fixture.debugElement
      .queryAll(By.directive(InventoryItemCardComponent))
      .find(
        c =>
          (c.componentInstance as InventoryItemCardComponent).item().itemInstanceId ===
          itemInstanceId,
      );
    if (!debug) {
      throw new Error(`no card was rendered for ${itemInstanceId}`);
    }
    return debug;
  }

  it('shows the current lives, never the reserved ones', () => {
    const fixture = render(view({ currentLives: 2, reservedLives: 1, freeLives: 1 }));
    // `app-lives` receives currentLives only.
    const lives = livesOf(fixture);
    expect(lives.current()).toBe(2);
    expect(lives.max()).toBe(MAX_LIVES);
    expect(text(fixture)).toContain('2 de 3 vidas');
    expect(text(fixture)).toContain('1 libres');
  });

  it('renders one card per item, keyed by instance', () => {
    const v = view();
    const fixture = render(v);
    const cards = cardsOf(fixture);
    expect(cards).toHaveLength(v.items.length);
  });

  it('passes the free lives down so each card can decide on its own', () => {
    const fixture = render(view({ freeLives: 2 }));
    const card = cardsOf(fixture).find(
      c => c.item().itemInstanceId === INVENTORY_SEED_IDS.extraLife,
    );
    expect(card?.freeLives()).toBe(2);
  });

  it('re-emits the equip id coming from a card', () => {
    const fixture = render(view());
    const emitted: string[] = [];
    fixture.componentInstance.equip.subscribe(id => emitted.push(id));
    cardDebugOf(fixture, INVENTORY_SEED_IDS.extraLife).triggerEventHandler(
      'equip',
      INVENTORY_SEED_IDS.extraLife,
    );
    expect(emitted).toEqual([INVENTORY_SEED_IDS.extraLife]);
  });

  it('marks only the busy item as busy', () => {
    const fixture = render(view());
    fixture.componentRef.setInput('busyItemId', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();
    const busy = cardsOf(fixture)
      .filter(c => c.busy())
      .map(c => c.item().itemInstanceId);
    expect(busy).toEqual([INVENTORY_SEED_IDS.extraLife]);
  });

  it('shows no empty state when there are items', () => {
    expect(sel(render(view()), 'generic-empty-state')).toBeNull();
  });

  it('shows the empty state instead of the list when nothing is owned', () => {
    const fixture = render(view({ items: [] }));
    expect(sel(fixture, 'generic-empty-state')).not.toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(InventoryItemCardComponent))).toHaveLength(0);
  });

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

  it('falls back to a default notice when the backend sends a stale view with no text', () => {
    const fixture = render(view({ stale: true, notice: null }));
    expect(text(fixture)).toContain('Accounting no respondió');
  });

  it('still lists the items while degraded: the last known data is shown', () => {
    const v = view({ stale: true, notice: 'Accounting no respondió' });
    const fixture = render(v);
    expect(sel(fixture, 'generic-callout')).not.toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(InventoryItemCardComponent))).toHaveLength(
      v.items.length,
    );
  });

  it('emits refresh from the degraded notice', () => {
    const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
    let refreshed = 0;
    fixture.componentInstance.refresh.subscribe(() => refreshed++);
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(b => b.textContent?.includes('volver a intentar'));
    button?.click();
    expect(refreshed).toBe(1);
  });
});
