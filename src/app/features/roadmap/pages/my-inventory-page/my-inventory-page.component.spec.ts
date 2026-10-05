import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { MyInventoryPageComponent } from './my-inventory-page.component';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';
import { inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';

function view(over: Partial<InventoryView> = {}): InventoryView {
  return { ...inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID), ...over };
}

/** Port stub answering whatever the test needs; no HTTP, no TestBed indirection. */
class StubPort extends InventoryDataPort {
  reads = 0;
  lastCourseId: string | null = null;
  inventory: Observable<InventoryView> = of(view());

  getInventory(courseId: string): Observable<InventoryView> {
    this.reads++;
    this.lastCourseId = courseId;
    return this.inventory;
  }
}

describe('MyInventoryPageComponent', () => {
  let port: StubPort;

  beforeEach(async () => {
    port = new StubPort();
    await TestBed.configureTestingModule({
      imports: [MyInventoryPageComponent],
      providers: [provideRouter([]), { provide: InventoryDataPort, useValue: port }],
    }).compileComponents();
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

  it('reads the inventory through the port on creation', () => {
    render();
    expect(port.reads).toBe(1);
    expect(port.lastCourseId).toBe(COURSE_SEED_ID);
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

  it('offers no equip or unequip control: the screen is read-only', () => {
    const fixture = render();
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).map(b => b.textContent ?? '');
    expect(buttons.some(b => b.includes('equipar'))).toBe(false);
    expect(buttons.some(b => b.includes('desequipar'))).toBe(false);
  });
});
