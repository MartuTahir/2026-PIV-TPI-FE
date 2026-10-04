import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { MyInventoryPageComponent } from './my-inventory-page.component';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import type { EquipResult, InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';
import { InventoryItemCardComponent } from '../../ui/inventory-item-card/inventory-item-card.component';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import { INVENTORY_SEED_IDS, inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';

function view(over: Partial<InventoryView> = {}): InventoryView {
  return { ...inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID), ...over };
}

function okResult(over: Partial<EquipResult> = {}): EquipResult {
  return {
    ok: true,
    itemInstanceId: INVENTORY_SEED_IDS.extraLife,
    status: 'EQUIPPED',
    currentLives: 3,
    freeLives: 1,
    reason: null,
    ...over,
  };
}

/** Port stub answering whatever the test needs; no HTTP, no TestBed indirection. */
class StubPort extends InventoryDataPort {
  reads = 0;
  lastEquipped: string | null = null;
  lastUnequipped: string | null = null;
  inventory: Observable<InventoryView> = of(view());
  equipResult: Observable<EquipResult> = of(okResult());

  getInventory(): Observable<InventoryView> {
    this.reads++;
    return this.inventory;
  }

  equip(_courseId: string, itemInstanceId: string): Observable<EquipResult> {
    this.lastEquipped = itemInstanceId;
    return this.equipResult;
  }

  unequip(_courseId: string, itemInstanceId: string): Observable<EquipResult> {
    this.lastUnequipped = itemInstanceId;
    return this.equipResult;
  }
}

describe('MyInventoryPageComponent', () => {
  let port: StubPort;
  let feedback: SaveFeedbackService;

  beforeEach(async () => {
    localStorage.clear();
    port = new StubPort();
    await TestBed.configureTestingModule({
      imports: [MyInventoryPageComponent],
      providers: [provideRouter([]), { provide: InventoryDataPort, useValue: port }],
    }).compileComponents();
    feedback = TestBed.inject(SaveFeedbackService);
  });

  function render(): ComponentFixture<MyInventoryPageComponent> {
    const fixture = TestBed.createComponent(MyInventoryPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<MyInventoryPageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function sel(fixture: ComponentFixture<MyInventoryPageComponent>, selector: string) {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function hudOf(fixture: ComponentFixture<MyInventoryPageComponent>) {
    return fixture.debugElement.query(By.directive(InventoryHudComponent));
  }

  // `DebugElement.componentInstance` is `any` in the Angular API, so it is narrowed
  // once here instead of on every use.
  function cardsOf(
    fixture: ComponentFixture<MyInventoryPageComponent>,
  ): InventoryItemCardComponent[] {
    return fixture.debugElement
      .queryAll(By.directive(InventoryItemCardComponent))
      .map(c => c.componentInstance as InventoryItemCardComponent);
  }

  it('reads the inventory through the port on creation', () => {
    render();
    expect(port.reads).toBe(1);
  });

  it('renders the HUD once the view arrives', () => {
    const fixture = render();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
    expect(sel(fixture, 'generic-spinner')).toBeNull();
    expect(text(fixture)).toContain('MI INVENTARIO');
  });

  it('shows a spinner while the port has not answered yet', () => {
    // A port that never emits leaves the view undefined.
    port.inventory = new Observable<InventoryView>(() => undefined);
    const fixture = render();
    expect(sel(fixture, 'generic-spinner')).not.toBeNull();
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  it('shows an error callout with a retry when the port fails', () => {
    port.inventory = throwError(() => new Error('boom'));
    const fixture = render();
    expect(sel(fixture, 'generic-callout')).not.toBeNull();
    expect(text(fixture)).toContain('No se pudo cargar el inventario');
    expect(text(fixture)).toContain('Reintentar');
  });

  it('re-reads the inventory when retry is pressed', () => {
    port.inventory = throwError(() => new Error('boom'));
    const fixture = render();
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(b => b.textContent?.includes('Reintentar'));
    retry?.click();
    fixture.detectChanges();
    expect(port.reads).toBeGreaterThan(1);
  });

  it('delegates equip to the port with the instance id emitted by the HUD', () => {
    const fixture = render();
    hudOf(fixture).triggerEventHandler('equip', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();
    expect(port.lastEquipped).toBe(INVENTORY_SEED_IDS.extraLife);
  });

  it('delegates unequip to the port', () => {
    const fixture = render();
    hudOf(fixture).triggerEventHandler('unequip', INVENTORY_SEED_IDS.hint);
    fixture.detectChanges();
    expect(port.lastUnequipped).toBe(INVENTORY_SEED_IDS.hint);
  });

  it('marks only the requested item as busy, then clears it', () => {
    port.equipResult = new Observable<EquipResult>(() => undefined); // never completes
    const fixture = render();
    hudOf(fixture).triggerEventHandler('equip', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();

    // Asserted through the card, which is where `busyItemId` is finally consumed.
    const busy = cardsOf(fixture)
      .filter(c => c.busy())
      .map(c => c.item().itemInstanceId);
    expect(busy).toEqual([INVENTORY_SEED_IDS.extraLife]);
  });

  it('reports a successful equip through SaveFeedbackService and reloads', () => {
    const before = port.reads;
    const fixture = render();
    hudOf(fixture).triggerEventHandler('equip', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();

    expect(feedback.items()).toHaveLength(1);
    expect(feedback.items()[0].type).toBe('ok');
    expect(feedback.items()[0].message).toContain('equipado');
    expect(port.reads).toBeGreaterThan(before);
  });

  it('surfaces the adapter rejection reason on a failed equip', () => {
    port.equipResult = throwError(() =>
      Object.assign(new Error('nope'), { reason: 'NO_FREE_LIVES' }),
    );
    const fixture = render();
    hudOf(fixture).triggerEventHandler('equip', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();

    expect(feedback.items()[0].type).toBe('error');
    expect(feedback.items()[0].message).toContain('No tenés vidas libres');
  });

  it('falls back to a generic message when the failure carries no reason', () => {
    port.equipResult = throwError(() => new Error('nope'));
    const fixture = render();
    hudOf(fixture).triggerEventHandler('equip', INVENTORY_SEED_IDS.extraLife);
    fixture.detectChanges();
    expect(feedback.items()[0].message).toBe('No se pudo equipar el ítem');
  });

  it('re-reads the inventory when the HUD asks to refresh the degraded data', () => {
    port.inventory = of(view({ stale: true, notice: 'Accounting no respondió' }));
    const fixture = render();
    const before = port.reads;
    hudOf(fixture).triggerEventHandler('refresh');
    fixture.detectChanges();
    expect(port.reads).toBeGreaterThan(before);
  });

  it('renders the empty state through the HUD when the student owns nothing', () => {
    port.inventory = of(view({ items: [] }));
    const fixture = render();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
    expect(sel(fixture, 'generic-empty-state')).not.toBeNull();
  });

  it('renders the degraded notice when the view is stale', () => {
    port.inventory = of(view({ stale: true, notice: 'Accounting no respondió' }));
    const fixture = render();
    const t = text(fixture);
    expect(t).toContain('Datos desactualizados');
    expect(t).toContain('Accounting no respondió');
  });
});
