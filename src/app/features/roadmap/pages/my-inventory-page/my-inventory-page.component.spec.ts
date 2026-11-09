import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { DebugElement, type ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, defer, Observable, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type {
  BackendAccountState,
  BackendEquipSelection,
  BackendEquipSelectionItem,
  BackendInventory,
  BackendInventoryItem,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';

/** What Accounting answers as equipped now: these units, each in a row. */
const saved = (ids: readonly string[]): BackendEquipSelectionItem[] =>
  ids.map(itemInstanceId => ({ itemInstanceId, row: 'PRACTICAL' }));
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

/** The units of a Roadmap view as Accounting reports them in `GET .../me/items`. */
function backendItems(source: InventoryView): BackendInventoryItem[] {
  return source.items.map(item => ({
    itemInstanceId: item.itemInstanceId,
    itemName: item.itemName,
    itemType: item.itemType,
    status: item.status as BackendInventoryItem['status'],
    createdDatetime: '2026-10-01T00:00:00Z',
    catalogItemId: item.catalogItemId,
    itemEffect: item.itemEffect,
    applicableChallengeScope:
      item.applicableChallengeScope as BackendInventoryItem['applicableChallengeScope'],
    usableInExams: item.usableInExams ?? true,
    maxCharges: item.maxCharges,
    remainingUses: item.remainingUses,
  }));
}

/** A unit that Accounting has equipped and the Roadmap read does not know about. */
function equippedElsewhere(id: string): BackendInventoryItem {
  return {
    itemInstanceId: id,
    itemName: `Equipado desde otro lado ${id}`,
    itemType: 'SHIELD',
    status: 'EQUIPPED',
    createdDatetime: '2026-10-01T00:00:00Z',
    catalogItemId: `catalog-${id}`,
    itemEffect: 'ABSORB_FAILURE',
    applicableChallengeScope: 'ALL',
    usableInExams: true,
    maxCharges: 1,
    remainingUses: 1,
  };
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
  let routeCourseId: string | null;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let sessionRole: string | undefined;
  let accountAnswer: Observable<BackendAccountState>;
  let accountCourseIds: string[];
  let saveAnswer: Observable<BackendEquipSelection>;
  let saves: { courseId: string; itemInstanceIds: string[]; items: BackendEquipSelectionItem[] }[];
  let freshAnswer: Observable<BackendInventory>;
  let freshReads: string[];

  beforeEach(async () => {
    port = new StubPort();
    routeCourseId = ROUTED_COURSE_ID;
    sessionRole = 'student';
    accountAnswer = of(account());
    accountCourseIds = [];
    saveAnswer = of({ equipped: [], items: saved([]), unequipped: [], rejected: [] });
    saves = [];
    freshAnswer = of({ items: backendItems(view()) });
    freshReads = [];
    queryParams = new BehaviorSubject(convertToParamMap({ course: ROUTED_COURSE_ID }));
    await TestBed.configureTestingModule({
      imports: [MyInventoryPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: InventoryDataPort, useValue: port },
        {
          provide: AccountingApiService,
          useValue: {
            // The real one is an httpResource; an rxResource has the same shape for the page.
            myAccountResource: (
              courseId: () => string | undefined,
            ): ResourceRef<BackendAccountState | undefined> =>
              rxResource({
                params: courseId,
                stream: ({ params }) => {
                  accountCourseIds.push(params);
                  return accountAnswer;
                },
              }),
            getMyItems: (courseId: string): Observable<BackendInventory> => {
              freshReads.push(courseId);
              return freshAnswer;
            },
            replaceMyEquipment: (
              courseId: string,
              items: readonly BackendEquipSelectionItem[],
            ): Observable<BackendEquipSelection> => {
              saves.push({
                courseId,
                itemInstanceIds: items.map(item => item.itemInstanceId),
                items: [...items],
              });
              return saveAnswer;
            },
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams,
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

  /** Lets the resources of the page answer: each one needs a turn of the event loop. */
  async function settle(fixture: ComponentFixture<MyInventoryPageComponent>): Promise<void> {
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
  }

  async function render(): Promise<ComponentFixture<MyInventoryPageComponent>> {
    queryParams.next(convertToParamMap(routeCourseId ? { course: routeCourseId } : {}));
    const fixture = TestBed.createComponent(MyInventoryPageComponent);
    await settle(fixture);
    return fixture;
  }

  it('returns the student to the archipelago of the inventory course', async () => {
    const fixture = await render();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
    ).toBe(`/roadmap/play/${ROUTED_COURSE_ID}`);
  });

  it('preserves roadmap/group selection on return and ignores arbitrary destinations', async () => {
    const fixture = await render();
    queryParams.next(
      convertToParamMap({
        course: ROUTED_COURSE_ID,
        roadmap: 'r-2',
        group: 'g-2',
        returnTo: 'https://outside.invalid',
      }),
    );
    await settle(fixture);
    const href = (fixture.nativeElement as HTMLElement)
      .querySelector('.bar a')!
      .getAttribute('href')!;
    expect(href).toBe(`/roadmap/play/${ROUTED_COURSE_ID}?roadmap=r-2&group=g-2`);
    expect(href).not.toContain('outside.invalid');
  });

  it('updates the return course when the same inventory page changes course', async () => {
    const fixture = await render();
    queryParams.next(convertToParamMap({ course: 'cohort-next' }));
    await settle(fixture);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
    ).toBe('/roadmap/play/cohort-next');
  });

  it('returns to the same organization without losing roadmap or group selection', async () => {
    const url = vi
      .spyOn(TestBed.inject(Router), 'url', 'get')
      .mockReturnValue('/o/tup/roadmap/student/inventory');
    try {
      const fixture = await render();
      queryParams.next(
        convertToParamMap({ course: ROUTED_COURSE_ID, roadmap: 'r-2', group: 'g-2' }),
      );
      await settle(fixture);

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
      ).toBe(`/o/tup/roadmap/play/${ROUTED_COURSE_ID}?roadmap=r-2&group=g-2`);
    } finally {
      url.mockRestore();
    }
  });

  it.each(['no-course', 'not-student'] as const)(
    'returns %s sessions to course selection',
    async state => {
      if (state === 'no-course') routeCourseId = null;
      else sessionRole = 'teacher';
      const fixture = await render();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
      ).toBe('/courses');
    },
  );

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

  it('reads the inventory through the port on creation', async () => {
    await render();
    expect(port.reads).toBe(1);
    expect(port.lastCourseId).toBe(ROUTED_COURSE_ID);
  });

  it('uses the menu course instead of the current route without navigating', async () => {
    queryParams.next(convertToParamMap({ course: ROUTED_COURSE_ID }));
    const fixture = TestBed.createComponent(MyInventoryPageComponent);
    fixture.componentRef.setInput('embeddedCourseId', OTHER_COURSE_ID);
    await settle(fixture);
    expect(port.lastCourseId).toBe(OTHER_COURSE_ID);
    expect(accountCourseIds).toContain(OTHER_COURSE_ID);
  });

  it('gives the HUD the maximum lives that Accounting reports for the routed course', async () => {
    accountAnswer = of(account({ maxLives: 5 }));
    const fixture = await render();
    expect(accountCourseIds).toEqual([ROUTED_COURSE_ID]);
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBe(5);
  });

  it('leaves the maximum unknown when Accounting fails, and still shows the inventory', async () => {
    accountAnswer = throwError(() => new Error('accounting down'));
    const fixture = await render();
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBeNull();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
  });

  it('does not trust a maximum that is not a positive whole number', async () => {
    accountAnswer = of(account({ maxLives: 0 }));
    const fixture = await render();
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).maxLives()).toBeNull();
  });

  it('does not ask Accounting for lives when nothing was requested', async () => {
    routeCourseId = null;
    await render();
    expect(accountCourseIds).toEqual([]);
  });

  it('follows the course id from the route instead of the mock seed', async () => {
    routeCourseId = OTHER_COURSE_ID;
    await render();
    expect(port.reads).toBe(1);
    expect(port.lastCourseId).toBe(OTHER_COURSE_ID);
  });

  it('asks to choose a course, with no load error, when the route carries none', async () => {
    routeCourseId = null;
    const fixture = await render();
    expect(port.reads).toBe(0);
    expect(text(fixture)).toContain('Elegí un curso para ver tu inventario');
    expect(text(fixture)).toContain('Ir a mis cursos');
    expect(text(fixture)).not.toContain('No se pudo cargar el inventario');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  it('explains the inventory is for students, with no load error, outside a student session', async () => {
    sessionRole = 'teacher';
    const fixture = await render();
    expect(port.reads).toBe(0);
    expect(text(fixture)).toContain('El inventario es para estudiantes');
    expect(text(fixture)).not.toContain('No se pudo cargar el inventario');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(text(fixture)).not.toContain('No estás inscripto');
    expect(sel(fixture, 'app-inventory-hud')).toBeNull();
  });

  it('renders the HUD once the view arrives', async () => {
    const fixture = await render();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
    expect(sel(fixture, 'generic-spinner')).toBeNull();
    expect(text(fixture)).toContain('MI INVENTARIO');
  });

  it('shows a spinner, announced as busy, while the port has not answered yet', async () => {
    // A port that never emits leaves the view undefined.
    port.inventory = new Observable<InventoryView>(() => undefined);
    const fixture = await render();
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

  it('offers no retry on 403 because retrying cannot enrol the student', async () => {
    port.inventory = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
    const fixture = await render();
    expect(text(fixture)).toContain('No estás inscripto en este curso');
    expect(text(fixture)).not.toContain('Reintentar');
    expect(retryOf(fixture)).toBeUndefined();
  });

  it('offers a retry on 503 because there is no previous reading yet', async () => {
    port.inventory = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = await render();
    expect(text(fixture)).toContain('Inventario no disponible');
    expect(retryOf(fixture)).toBeDefined();
  });

  it('falls back to the generic message and a retry on an unknown failure', async () => {
    port.inventory = throwError(() => new Error('boom'));
    const fixture = await render();
    expect(text(fixture)).toContain('No se pudo cargar el inventario');
    expect(retryOf(fixture)).toBeDefined();
  });

  it('does not mistake the 403 message for a retryable one', async () => {
    port.inventory = throwError(() => new InventoryApiError('no inscripto', 403, 'not-enrolled'));
    const fixture = await render();
    expect(text(fixture)).not.toContain('Probá de nuevo');
  });

  it('re-reads the inventory when retry is pressed', async () => {
    port.inventory = throwError(() => new InventoryApiError('sin inventario', 503, 'unavailable'));
    const fixture = await render();
    retryOf(fixture)?.click();
    await settle(fixture);
    expect(port.reads).toBeGreaterThan(1);
  });

  it('re-reads the inventory when the HUD asks to refresh the degraded data', async () => {
    port.inventory = of(view({ stale: true, notice: 'Accounting no respondió' }));
    const fixture = await render();
    const before = port.reads;
    hudOf(fixture).triggerEventHandler('refresh');
    await settle(fixture);
    expect(port.reads).toBeGreaterThan(before);
  });

  it('renders the empty state through the HUD when the student owns nothing', async () => {
    port.inventory = of(view({ items: [] }));
    const fixture = await render();
    expect(sel(fixture, 'app-inventory-hud')).not.toBeNull();
    expect(sel(fixture, 'generic-empty-state')).not.toBeNull();
  });

  it('renders the degraded notice when the view is stale', async () => {
    port.inventory = of(view({ stale: true, notice: 'Accounting no respondió' }));
    const fixture = await render();
    const t = text(fixture);
    expect(t).toContain('Datos desactualizados');
    expect(t).toContain('Accounting no respondió');
  });

  it('cancels the old course read and ignores its late response when the query changes', async () => {
    let cancelled = false;
    port.inventory = new Observable<InventoryView>(subscriber => {
      const timer = setTimeout(() => subscriber.next(view({ courseId: ROUTED_COURSE_ID })), 10000);
      return (): void => {
        cancelled = true;
        clearTimeout(timer);
      };
    });
    const fixture = await render();
    port.inventory = of(view({ courseId: OTHER_COURSE_ID }));
    queryParams.next(convertToParamMap({ course: OTHER_COURSE_ID }));
    await settle(fixture);
    expect(cancelled).toBe(true);
    expect(port.lastCourseId).toBe(OTHER_COURSE_ID);
    expect((hudOf(fixture).componentInstance as InventoryHudComponent).view().courseId).toBe(
      OTHER_COURSE_ID,
    );
  });

  describe('equipping', () => {
    /** Presses the first tile of the backpack and then the equip button. */
    async function pickFirstAndEquip(
      fixture: ComponentFixture<MyInventoryPageComponent>,
    ): Promise<void> {
      const root = fixture.nativeElement as HTMLElement;
      root
        .querySelector<HTMLButtonElement>('app-inventory-board generic-item-tile button')
        ?.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('app-inventory-dock .action button')?.click();
      await settle(fixture);
    }

    const LIFE = INVENTORY_SEED_IDS.extraLife;
    const HINT = INVENTORY_SEED_IDS.hint;

    it('saves the whole selection through Accounting for the routed course', async () => {
      saveAnswer = of({
        equipped: [LIFE, HINT],
        items: saved([LIFE, HINT]),
        unequipped: [],
        rejected: [],
      });
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(saves).toHaveLength(1);
      expect(saves[0].courseId).toBe(ROUTED_COURSE_ID);
      expect([...saves[0].itemInstanceIds].sort()).toEqual([LIFE, HINT].sort());
    });

    it('shows what Accounting says is equipped, without reading the inventory again', async () => {
      saveAnswer = of({
        equipped: [LIFE, HINT],
        items: saved([LIFE, HINT]),
        unequipped: [],
        rejected: [],
      });
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('Tu equipo · 2');
      expect(text(fixture)).not.toContain('No se pudo equipar');
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'app-inventory-dock .action button',
      );
      expect(button?.disabled).toBe(true);
      expect(port.reads).toBe(1);
    });

    it('says which units Accounting did not equip and keeps what it did', async () => {
      saveAnswer = of({
        equipped: [HINT],
        items: saved([HINT]),
        unequipped: [],
        rejected: [
          {
            itemInstanceId: LIFE,
            reason: 'ITEM_NOT_AVAILABLE',
            code: 'ACCOUNTING_ITEM_NOT_AVAILABLE',
          },
        ],
      });
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('No se pudo equipar');
      expect(text(fixture)).toContain('están reservados para un desafío o ya se usaron');
      expect(text(fixture)).toContain('Tu equipo · 1');
    });

    it('explains a failed save and reads the inventory again to show what is really equipped', async () => {
      saveAnswer = throwError(() => new Error('accounting down'));
      // Every read of the backend brings a new object, as the HTTP adapter does.
      port.inventory = defer(() => of(view()));
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(text(fixture)).toContain('No pudimos guardar tu equipamiento');
      expect(port.reads).toBe(2);
      expect(text(fixture)).toContain('Tu equipo · 1');
    });

    it('does not save while another save is going on', async () => {
      saveAnswer = new Observable<BackendEquipSelection>(() => undefined);
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'app-inventory-dock .action button',
      );
      expect(button?.disabled).toBe(true);
      button?.click();
      await settle(fixture);
      expect(saves).toHaveLength(1);
    });

    it('reads what Accounting has equipped before saving, for the routed course', async () => {
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(freshReads).toEqual([ROUTED_COURSE_ID]);
    });

    it('keeps what was equipped from somewhere else while the screen was open', async () => {
      freshAnswer = of({ items: [...backendItems(view()), equippedElsewhere('other-tab')] });
      saveAnswer = of({
        equipped: [LIFE, HINT, 'other-tab'],
        items: saved([LIFE, HINT, 'other-tab']),
        unequipped: [],
        rejected: [],
      });
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect([...saves[0].itemInstanceIds].sort()).toEqual([HINT, LIFE, 'other-tab'].sort());
    });

    it('does not send a unit that was reserved meanwhile, and tells the student', async () => {
      freshAnswer = of({
        items: backendItems(view()).map(item =>
          item.itemInstanceId === LIFE ? { ...item, status: 'RESERVED' as const } : item,
        ),
      });
      saveAnswer = of({ equipped: [HINT], items: saved([HINT]), unequipped: [], rejected: [] });
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(saves[0].itemInstanceIds).toEqual([HINT]);
      expect(text(fixture)).toContain('Alguna unidad ya no estaba disponible');
    });

    it('ignores the answer of a save that ends after the student moved to another course', async () => {
      const late = new Subject<BackendEquipSelection>();
      saveAnswer = late;
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(saves).toHaveLength(1);

      port.inventory = of(view({ courseId: OTHER_COURSE_ID }));
      queryParams.next(convertToParamMap({ course: OTHER_COURSE_ID }));
      await settle(fixture);
      const before = (hudOf(fixture).componentInstance as InventoryHudComponent).view();

      late.next({ equipped: [], items: [], unequipped: [], rejected: [] });
      late.complete();
      await settle(fixture);

      const after = (hudOf(fixture).componentInstance as InventoryHudComponent).view();
      expect(after.items).toEqual(before.items);
      expect(text(fixture)).not.toContain('No pudimos');
    });

    it('does not save, and says so, when what was equipped elsewhere leaves no room', async () => {
      const nine = Array.from({ length: 9 }, (_, i) => equippedElsewhere(`other-${i}`));
      freshAnswer = of({ items: [...backendItems(view()), ...nine] });
      port.inventory = defer(() => of(view()));
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(saves).toHaveLength(0);
      expect(text(fixture)).toContain('Mientras tanto se equipó algo desde otro lado');
      // The inventory is read again to show what is really equipped.
      expect(port.reads).toBe(2);
    });

    it('does not save, and explains it, when reading what Accounting has equipped fails', async () => {
      freshAnswer = throwError(() => new Error('accounting down'));
      port.inventory = defer(() => of(view()));
      const fixture = await render();
      await pickFirstAndEquip(fixture);
      expect(saves).toHaveLength(0);
      expect(text(fixture)).toContain('No pudimos guardar tu equipamiento');
      expect(port.reads).toBe(2);
    });
  });
});
