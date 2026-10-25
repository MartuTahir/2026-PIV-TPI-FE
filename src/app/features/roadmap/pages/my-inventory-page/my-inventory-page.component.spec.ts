import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { defer, Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type {
  BackendAccountState,
  BackendEquipSelection,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { MyInventoryPageComponent } from './my-inventory-page.component';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import { InventoryApiError } from '../../data-access/inventory/inventory-error';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';
import { INVENTORY_SEED_IDS, inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';

/** Course id carried by the route under test: deliberately not the mock seed. */
const ROUTED_COURSE_ID = '20000000-0000-4000-8000-000000000002';

/** A second routed id, proving the page follows the route instead of a constant. */
const OTHER_COURSE_ID = '40000000-0000-4000-8000-000000000004';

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

function account(over: Partial<BackendAccountState> = {}): BackendAccountState {
  return {
    availableBalance: 100,
    totalBalance: 100,
    reservedBalance: 0,
    currentLives: 3,
    maxLives: 5,
    reservedLives: 0,
    totalLivesLost: 0,
    isActive: true,
    ...over,
  };
}

describe('MyInventoryPageComponent', () => {
  let port: StubPort;
  let routeCourseId: string | null;
  let sessionRole: string | undefined;
  let accountAnswer: Observable<BackendAccountState>;
  let accountCourseIds: string[];
  let saveAnswer: Observable<BackendEquipSelection>;
  let saves: { courseId: string; itemInstanceIds: string[] }[];

  beforeEach(async () => {
    port = new StubPort();
    routeCourseId = ROUTED_COURSE_ID;
    sessionRole = 'student';
    accountAnswer = of(account());
    accountCourseIds = [];
    saveAnswer = of({ equipped: [], unequipped: [], rejected: [] });
    saves = [];
    await TestBed.configureTestingModule({
      imports: [MyInventoryPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: InventoryDataPort, useValue: port },
        {
          provide: AccountingApiService,
          useValue: {
            getMyAccount: (courseId: string): Observable<BackendAccountState> => {
              accountCourseIds.push(courseId);
              return accountAnswer;
            },
            replaceMyEquipment: (
              courseId: string,
              itemInstanceIds: readonly string[],
            ): Observable<BackendEquipSelection> => {
              saves.push({ courseId, itemInstanceIds: [...itemInstanceIds] });
              return saveAnswer;
            },
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string): string | null => (key === 'course' ? routeCourseId : null),
              },
            },
          },
        },
        { provide: AuthService, useValue: { roles: (): string | undefined => sessionRole } },
      ],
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

  function sel(
    fixture: ComponentFixture<MyInventoryPageComponent>,
    selector: string,
  ): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function hudOf(fixture: ComponentFixture<MyInventoryPageComponent>): DebugElement {
    return fixture.debugElement.query(By.directive(InventoryHudComponent));
  }

  it('reads the inventory through the port on creation', () => {
    render();
    expect(port.reads).toBe(1);
    expect(port.lastCourseId).toBe(ROUTED_COURSE_ID);
  });

  it('gives the HUD the maximum lives that Accounting reports for the routed course', () => {
    accountAnswer = of(account({ maxLives: 5 }));
    const fixture = render();
    expect(accountCourseIds).toEqual([ROUTED_COURSE_ID]);
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBe(5);
  });

  it('leaves the maximum unknown when Accounting fails, and still shows the inventory', () => {
    accountAnswer = throwError(() => new Error('accounting down'));
    const fixture = render();
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBeNull();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
  });

  it('does not trust a maximum that is not a positive whole number', () => {
    accountAnswer = of(account({ maxLives: 0 }));
    const fixture = render();
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBeNull();
  });

  it('does not ask Accounting for lives when nothing was requested', () => {
    routeCourseId = null;
    render();
    expect(accountCourseIds).toEqual([]);
  });

  it('follows the course id from the route instead of the mock seed', () => {
    routeCourseId = OTHER_COURSE_ID;
    render();
    expect(port.reads).toBe(1);
    expect(port.lastCourseId).toBe(OTHER_COURSE_ID);
  });

  it('asks to choose a course, with no load error, when the route carries none', () => {
    routeCourseId = null;
    const fixture = render();
    expect(port.reads).toBe(0);
    expect(text(fixture)).toContain('Elegí un curso para ver tu inventario');
    expect(text(fixture)).toContain('Ir a mis cursos');
    expect(text(fixture)).not.toContain('No se pudo cargar el inventario');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  it('explains the inventory is for students, with no load error, outside a student session', () => {
    sessionRole = 'teacher';
    const fixture = render();
    expect(port.reads).toBe(0);
    expect(text(fixture)).toContain('El inventario es para estudiantes');
    expect(text(fixture)).not.toContain('No se pudo cargar el inventario');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(text(fixture)).not.toContain('No estás inscripto');
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  it('renders the HUD once the view arrives', () => {
    const fixture = render();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
    expect(sel(fixture, 'generic-spinner')).toBeNull();
    expect(text(fixture)).toContain('MI INVENTARIO');
  });

  it('shows a spinner, announced as busy, while the port has not answered yet', () => {
    // A port that never emits leaves the view undefined.
    port.inventory = new Observable<InventoryView>(() => undefined);
    const fixture = render();
    expect(sel(fixture, '[aria-busy="true"] generic-spinner')).not.toBeNull();
    expect(
      sel(fixture, 'generic-spinner [role="status"]')?.getAttribute('aria-label'),
    ).toBeTruthy();
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  function retryOf(
    fixture: ComponentFixture<MyInventoryPageComponent>,
  ): HTMLButtonElement | undefined {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b =>
      b.textContent?.includes('Reintentar'),
    );
  }

  it('offers no retry on 403 because retrying cannot enrol the student', () => {
    port.inventory = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
    const fixture = render();
    expect(text(fixture)).toContain('No estás inscripto en este curso');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(retryOf(fixture)).toBeUndefined();
  });

  it('offers a retry on 503 because there is no previous reading yet', () => {
    port.inventory = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = render();
    expect(text(fixture)).toContain('Inventario no disponible');
    expect(retryOf(fixture)).toBeDefined();
  });

  it('falls back to the generic message and a retry on an unknown failure', () => {
    port.inventory = throwError(() => new Error('boom'));
    const fixture = render();
    expect(text(fixture)).toContain('No se pudo cargar el inventario');
    expect(retryOf(fixture)).toBeDefined();
  });

  it('does not mistake the 403 message for a retryable one', () => {
    port.inventory = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
    const fixture = render();
    expect(text(fixture)).not.toContain('Probá de nuevo');
  });

  it('re-reads the inventory when retry is pressed', () => {
    port.inventory = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = render();
    retryOf(fixture)?.click();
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

  describe('equipping', () => {
    /** Presses the first tile of the backpack and then the equip button. */
    function pickFirstAndEquip(fixture: ComponentFixture<MyInventoryPageComponent>): void {
      const root = fixture.nativeElement as HTMLElement;
      root
        .querySelector<HTMLButtonElement>('app-inventory-board generic-item-tile button')
        ?.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('app-inventory-dock .action button')?.click();
      fixture.detectChanges();
    }

    const LIFE = INVENTORY_SEED_IDS.extraLife;
    const HINT = INVENTORY_SEED_IDS.hint;

    it('saves the whole selection through Accounting for the routed course', () => {
      saveAnswer = of({ equipped: [LIFE, HINT], unequipped: [], rejected: [] });
      const fixture = render();
      pickFirstAndEquip(fixture);
      expect(saves).toHaveLength(1);
      expect(saves[0].courseId).toBe(ROUTED_COURSE_ID);
      expect([...saves[0].itemInstanceIds].sort()).toEqual([LIFE, HINT].sort());
    });

    it('shows what Accounting says is equipped, without reading the inventory again', () => {
      saveAnswer = of({ equipped: [LIFE, HINT], unequipped: [], rejected: [] });
      const fixture = render();
      pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('Tu equipo · 2');
      expect(text(fixture)).not.toContain('No se pudo equipar');
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'app-inventory-dock .action button',
      );
      expect(button?.disabled).toBe(true);
      expect(port.reads).toBe(1);
    });

    it('says which units Accounting did not equip and keeps what it did', () => {
      saveAnswer = of({
        equipped: [HINT],
        unequipped: [],
        rejected: [
          {
            itemInstanceId: LIFE,
            reason: 'ITEM_NOT_AVAILABLE',
            code: 'ACCOUNTING_ITEM_NOT_AVAILABLE',
          },
        ],
      });
      const fixture = render();
      pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('No se pudo equipar');
      expect(text(fixture)).toContain('están reservados para un desafío o ya se usaron');
      expect(text(fixture)).toContain('Tu equipo · 1');
    });

    it('explains a failed save and reads the inventory again to show what is really equipped', () => {
      saveAnswer = throwError(() => new Error('accounting down'));
      // Every read of the backend brings a new object, as the HTTP adapter does.
      port.inventory = defer(() => of(view()));
      const fixture = render();
      pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('No pudimos guardar tu equipamiento');
      expect(port.reads).toBe(2);
      expect(text(fixture)).toContain('Tu equipo · 1');
    });

    it('does not save while another save is going on', () => {
      saveAnswer = new Observable<BackendEquipSelection>(() => undefined);
      const fixture = render();
      pickFirstAndEquip(fixture);
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'app-inventory-dock .action button',
      );
      expect(button?.disabled).toBe(true);
      button?.click();
      fixture.detectChanges();
      expect(saves).toHaveLength(1);
    });
  });
});
