import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { GenericSegmented, GenericSelect } from '@2026-p4-fe/ui';

import { Observable, Subject, of, throwError } from 'rxjs';

import { ACCOUNTING_ROUTES } from '../../accounting.routes';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import type { AccountingHistoryQuery } from '../../data-access/accounting-http/accounting-api.service';
import type {
  BackendCoinsMovement,
  BackendEquipSelection,
  BackendHistoryPage,
  BackendLivesMovement,
} from '../../data-access/accounting-http/backend-accounting.dto';
import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import {
  CourseAccountingRef,
  CourseAccountingService,
  EquipSummaryRef,
  PendingPurchasesRef,
} from '../../data-access/course-accounting.service';
import type { BackendCourseEnrollment } from '../../data-access/course-http/course-enrollments-api.service';
import { EconomyInventoryComponent } from '../../ui/economy-inventory/economy-inventory.component';
import { AccountingPageComponent } from './accounting-page.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

interface State {
  loading?: boolean;
  error?: boolean;
  /** What the failed request threw; a generic error when not set. */
  failure?: unknown;
}

const failureOf = (state: State | undefined): unknown =>
  state?.error ? (state.failure ?? new Error('boom')) : undefined;

/** An Accounting `ErrorApi` answer, already in camelCase as the interceptor leaves it. */
const apiError = (status: number, error: string, requestId?: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, error: { status, error, requestId } });

const stubResource = <T>(value: T | undefined, state: State = {}): HttpResourceRef<T | undefined> =>
  ({
    value: () => value,
    isLoading: () => state.loading ?? false,
    error: () => failureOf(state),
    reload: vi.fn<() => void>(),
  }) as unknown as HttpResourceRef<T | undefined>;

const movementsPage = <T>(content: T[], totalElements: number): BackendHistoryPage<T> => ({
  content,
  page: 0,
  size: 200,
  totalElements,
  totalPages: 1,
});

const coin = (id: string): BackendCoinsMovement => ({
  id,
  amount: 20,
  balanceAfter: 0,
  movementType: 'CHALLENGE_CREDIT',
  sourceReferenceId: null,
  description: 'Quiz',
  createdDatetime: '2026-10-07T10:00:00',
  reversionOfId: null,
  reversedByEntryId: null,
});

type CoinsPage = BackendHistoryPage<BackendCoinsMovement>;
type LivesPage = BackendHistoryPage<BackendLivesMovement>;

interface Options {
  coins?: CoinsPage;
  lives?: LivesPage;
  /** State of the enrollments request, the list of courses. */
  enrollments?: State;
  /** State of the picked course request. */
  accounting?: State;
  /** State of the coins ledger request. */
  coinsState?: State;
  courses?: CourseAccounting[];
  /** Answer of the equipment selection; an empty success when not set. */
  equip?: () => Observable<BackendEquipSelection>;
}

/** Queries the page asked the movements ledgers for, read lazily like the resources do. */
interface Asked {
  coins: () => AccountingHistoryQuery | undefined;
  lives: () => AccountingHistoryQuery | undefined;
}

interface Opened {
  host: HTMLElement;
  asked: Asked;
  harness: RouterTestingHarness;
  enrollments: HttpResourceRef<BackendCourseEnrollment[] | undefined>;
  accounting: CourseAccountingRef;
  coins: HttpResourceRef<CoinsPage | undefined>;
  lives: HttpResourceRef<LivesPage | undefined>;
  /** Course the equipment summary is asked for; `undefined` while it is not asked. */
  summaryCourse: () => string | undefined;
  summary: EquipSummaryRef;
  /** Course the purchases in progress are asked for; `undefined` while they are not asked. */
  purchasesCourse: () => string | undefined;
  /** Spy of the equipment selections the page sent. */
  replaceMyEquipment: ReplaceMyEquipment;
}

type ReplaceMyEquipment = (
  courseId: string,
  ids: readonly string[],
) => Observable<BackendEquipSelection>;

async function open(url: string, options: Options = {}): Promise<Opened> {
  const asked = {} as Asked;
  const courses = options.courses ?? COURSES_FIXTURE;
  const listed = !options.enrollments?.loading && !options.enrollments?.error;
  const enrollments = stubResource<BackendCourseEnrollment[]>([], options.enrollments);
  const loaded = !options.accounting?.loading && !options.accounting?.error;
  let accounting = {} as CourseAccountingRef;
  const purchasesAsked: (() => string | undefined)[] = [];
  const pendingPurchases = (courseId: () => string | undefined): PendingPurchasesRef => {
    purchasesAsked.push(courseId);
    return {
      value: computed(() => (courseId() ? [] : undefined)),
      isLoading: signal(false),
      error: signal(undefined),
      reload: vi.fn<() => void>(),
    };
  };
  const summaryAsked: (() => string | undefined)[] = [];
  let summary = {} as EquipSummaryRef;
  const equipSummary = (courseId: () => string | undefined): EquipSummaryRef => {
    summaryAsked.push(courseId);
    summary = {
      value: computed(() =>
        courseId() ? { currentLives: 3, reservedLives: 1, equipped: [], reserved: [] } : undefined,
      ),
      isLoading: signal(false),
      error: signal(undefined),
      reload: vi.fn<() => void>(),
    };
    return summary;
  };
  const courseAccounting = (courseId: () => string | undefined): CourseAccountingRef => {
    accounting = {
      value: computed(() => (loaded ? courses.find(c => c.courseId === courseId()) : undefined)),
      isLoading: signal(options.accounting?.loading ?? false),
      error: signal(failureOf(options.accounting)),
      reload: vi.fn<() => void>(),
      reloadItems: vi.fn<() => void>(),
    };
    return accounting;
  };
  const coins = stubResource(options.coins ?? movementsPage([], 0), options.coinsState);
  const lives = stubResource(options.lives ?? movementsPage([], 0));
  const replaceMyEquipment = vi.fn<ReplaceMyEquipment>(() =>
    options.equip ? options.equip() : of({ equipped: [], unequipped: [], rejected: [] }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideSpanishI18n(),
      provideRouter([{ path: 'accounting', children: ACCOUNTING_ROUTES }]),
      {
        provide: CourseAccountingService,
        useValue: {
          enrollments,
          courses: signal(listed ? courses : []),
          courseAccounting,
          equipSummary,
          pendingPurchases,
        },
      },
      {
        provide: AccountingApiService,
        useValue: {
          myCoinsMovementsResource: (
            query: Asked['coins'],
          ): HttpResourceRef<CoinsPage | undefined> => {
            asked.coins = query;
            return coins;
          },
          myLivesMovementsResource: (
            query: Asked['lives'],
          ): HttpResourceRef<LivesPage | undefined> => {
            asked.lives = query;
            return lives;
          },
          replaceMyEquipment,
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, AccountingPageComponent);
  harness.detectChanges();
  return {
    host: harness.routeNativeElement!,
    asked,
    harness,
    enrollments,
    accounting,
    coins,
    lives,
    summaryCourse: () => summaryAsked[0]?.(),
    summary,
    purchasesCourse: () => purchasesAsked[0]?.(),
    replaceMyEquipment,
  };
}

describe('AccountingPageComponent', () => {
  describe('picked course', () => {
    const [first, second, third] = COURSES_FIXTURE;
    const crumb = (host: HTMLElement): string =>
      host.querySelector('app-economy-breadcrumb')?.textContent ?? '';
    const link = (host: HTMLElement, label: string): HTMLAnchorElement | undefined =>
      Array.from(host.querySelectorAll<HTMLAnchorElement>('app-economy-nav a')).find(a =>
        a.textContent?.includes(label),
      );
    const settle = async (harness: RouterTestingHarness): Promise<void> => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };

    it('opens the course named by the URL', async () => {
      const { host } = await open(`/accounting?course=${second.courseId}`);

      expect(crumb(host)).toContain(second.courseName);
    });

    it('opens the course named by the URL in the inventory too', async () => {
      const { host } = await open(`/accounting/inventory?course=${third.courseId}`);

      expect(crumb(host)).toContain(third.courseName);
    });

    it('falls back to the first course when the URL names an unknown one', async () => {
      const { host } = await open('/accounting?course=nope');

      expect(crumb(host)).toContain(first.courseName);
    });

    it('writes the course to the URL when the student picks another course', async () => {
      const { host, harness } = await open('/accounting');

      harness.fixture.debugElement
        .query(By.directive(GenericSegmented))
        .triggerEventHandler('valueChange', third.courseId);
      await settle(harness);

      expect(TestBed.inject(Router).url).toContain(`course=${third.courseId}`);
      expect(crumb(host)).toContain(third.courseName);
    });

    it('keeps the course when the student opens the inventory from the wallet', async () => {
      const { host, harness } = await open(`/accounting?course=${second.courseId}`);

      Array.from(host.querySelectorAll<HTMLElement>('generic-button'))
        .find(button => button.textContent?.includes('Ver inventario'))
        ?.click();
      await settle(harness);

      const url = TestBed.inject(Router).url;
      expect(url).toContain('/accounting/inventory');
      expect(url).toContain(`course=${second.courseId}`);
      expect(crumb(host)).toContain(second.courseName);
    });

    it('opens the market of the picked course from the inventory panel', async () => {
      const { host, harness } = await open(`/accounting?course=${second.courseId}`);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      Array.from(host.querySelectorAll<HTMLElement>('app-wallet-inventory-panel generic-button'))
        .find(button => button.textContent?.includes('Mercado'))
        ?.click();
      await settle(harness);

      expect(navigate).toHaveBeenCalledWith(['/marketplace/course', second.courseId]);
    });

    it('clears the resource filter when the course changes, also through browser back and forward', async () => {
      const { harness } = await open(`/accounting?course=${first.courseId}`);
      const resourceSelect = (): GenericSelect =>
        harness.fixture.debugElement.queryAll(By.directive(GenericSelect))[0]
          .componentInstance as GenericSelect;

      harness.fixture.debugElement
        .query(By.css('app-economy-stats'))
        .triggerEventHandler('filter', 'lives');
      harness.detectChanges();
      expect(resourceSelect().value()).toBe('lives');

      // A URL change that does not go through the course switch, like the back button does.
      await TestBed.inject(Router).navigateByUrl(`/accounting?course=${second.courseId}`);
      await settle(harness);

      expect(resourceSelect().value()).toBe('all');
    });

    it('does not warn about truncation while the movements are reloading', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 350),
        coinsState: { loading: true },
      });

      expect(host.querySelector('.notice')).toBeNull();
    });

    it('keeps the course in the Billetera and Inventario tabs of the nav and breadcrumb', async () => {
      const { host } = await open(`/accounting?course=${second.courseId}`);

      expect(link(host, 'Billetera')?.getAttribute('href')).toContain(`course=${second.courseId}`);
      expect(link(host, 'Inventario')?.getAttribute('href')).toContain(`course=${second.courseId}`);

      const crumbLinks = host.querySelectorAll<HTMLAnchorElement>(
        'app-economy-breadcrumb generic-breadcrumb a',
      );
      for (const a of crumbLinks) {
        expect(a.getAttribute('href')).toContain(`course=${second.courseId}`);
      }
    });
  });

  describe('truncated movements', () => {
    it('warns with the count of movements actually loaded when cut by the backend', async () => {
      const items = Array.from({ length: 50 }, (_, i) => coin(String(i)));
      const { host } = await open('/accounting', {
        coins: movementsPage(items, 350),
      });

      expect(host.querySelector('.notice')?.textContent).toContain('50');
    });

    it('stays quiet when every movement of the period was loaded', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 1),
      });

      expect(host.querySelector('.notice')).toBeNull();
    });
  });

  describe('sections and states', () => {
    const [first] = COURSES_FIXTURE;
    const DAY = 24 * 60 * 60 * 1000;
    const daysAgo = (iso: string | undefined): number =>
      (Date.now() - new Date(iso ?? '').getTime()) / DAY;
    const button = (root: HTMLElement, label: string): HTMLElement | undefined =>
      Array.from(root.querySelectorAll<HTMLElement>('generic-button')).find(b =>
        b.textContent?.includes(label),
      );

    it('shows the wallet at /accounting', async () => {
      const { host } = await open('/accounting');

      expect(host.querySelector('app-economy-stats')).not.toBeNull();
      expect(host.querySelector('app-wallet-movements')).not.toBeNull();
      expect(host.querySelector('app-economy-inventory')).toBeNull();
    });

    it('shows the full inventory at /accounting/inventory', async () => {
      const { host } = await open('/accounting/inventory');

      expect(host.querySelector('app-economy-inventory')).not.toBeNull();
      expect(host.querySelector('app-wallet-movements')).toBeNull();
    });

    it('explains how to equip, without promising a tap-to-equip', async () => {
      const { host } = await open('/accounting/inventory');

      expect(host.querySelector('generic-subtitle')?.textContent).not.toContain('Tocá');
      expect(host.querySelector('app-economy-inventory .hint')?.textContent).toContain(
        'Arrastrá un ítem a la maleta o usá Equipar.',
      );
    });

    it('shows the equipment summary of the picked course in the inventory', async () => {
      const { host, summaryCourse } = await open('/accounting/inventory');

      expect(summaryCourse()).toBe(first.courseId);
      expect(host.querySelector('app-equip-summary')?.textContent).toContain('Vidas');
    });

    it('shows the purchases in progress of the picked course in the wallet', async () => {
      const { host, purchasesCourse } = await open('/accounting');

      expect(purchasesCourse()).toBe(first.courseId);
      expect(host.querySelector('app-pending-purchases')?.textContent).toContain(
        'No tenés compras en curso',
      );
    });

    it('does not ask for the purchases in progress in the inventory', async () => {
      const { host, purchasesCourse } = await open('/accounting/inventory');

      expect(purchasesCourse()).toBeUndefined();
      expect(host.querySelector('app-pending-purchases')).toBeNull();
    });

    it('does not ask for the equipment summary in the wallet', async () => {
      const { host, summaryCourse } = await open('/accounting');

      expect(summaryCourse()).toBeUndefined();
      expect(host.querySelector('app-equip-summary')).toBeNull();
    });

    it('shows a spinner while the courses load', async () => {
      const { host } = await open('/accounting', { enrollments: { loading: true } });

      expect(host.querySelector('generic-spinner')).not.toBeNull();
      expect(host.querySelector('app-economy-nav')).toBeNull();
    });

    it('offers a retry when the courses fail to load, without sample courses', async () => {
      const { host, enrollments } = await open('/accounting', {
        enrollments: { error: true, failure: apiError(503, 'DEPENDENCY_UNAVAILABLE') },
      });

      expect(host.textContent).toContain('El servicio no está disponible');
      expect(host.querySelector('generic-segmented')).toBeNull();
      button(host, 'Reintentar')?.click();

      expect(enrollments.reload).toHaveBeenCalledTimes(1);
    });

    it('keeps the course switch while the picked course loads', async () => {
      const { host } = await open('/accounting', { accounting: { loading: true } });

      expect(host.querySelector('generic-segmented')).not.toBeNull();
      expect(host.querySelector('generic-spinner')).not.toBeNull();
      expect(host.querySelector('app-economy-stats')).toBeNull();
    });

    it('offers a retry when the picked course fails, without sample data', async () => {
      const { host, accounting } = await open('/accounting', { accounting: { error: true } });

      expect(host.textContent).toContain('No pudimos cargar tu economía');
      expect(host.querySelector('generic-segmented')).not.toBeNull();
      expect(host.querySelector('app-economy-stats')).toBeNull();
      button(host, 'Reintentar')?.click();

      expect(accounting.reload).toHaveBeenCalledTimes(1);
    });

    it('reloads the equipment summary too from the retry of a failed course', async () => {
      const { host, accounting, summary } = await open('/accounting/inventory', {
        accounting: { error: true },
      });

      button(host, 'Reintentar')?.click();

      expect(accounting.reload).toHaveBeenCalledTimes(1);
      expect(summary.reload).toHaveBeenCalledTimes(1);
    });

    it('says the account does not exist yet on a 404 ACCOUNT_NOT_FOUND', async () => {
      const { host, accounting } = await open('/accounting', {
        accounting: { error: true, failure: apiError(404, 'ACCOUNT_NOT_FOUND') },
      });

      expect(host.textContent).toContain('Todavía no tenés cuenta en este curso');
      button(host, 'Reintentar')?.click();
      expect(accounting.reload).toHaveBeenCalledTimes(1);
    });

    it('reads a bare 404 as an unavailable service, not as a missing account', async () => {
      const { host } = await open('/accounting', {
        accounting: { error: true, failure: new HttpErrorResponse({ status: 404 }) },
      });

      expect(host.textContent).toContain('El servicio no está disponible');
      expect(host.textContent).not.toContain('Todavía no tenés cuenta');
    });

    it('explains a 403 without offering a retry', async () => {
      const { host } = await open('/accounting', {
        accounting: { error: true, failure: apiError(403, 'ACCESS_FORBIDDEN') },
      });

      expect(host.textContent).toContain('solo para los alumnos del curso');
      expect(button(host, 'Reintentar')).toBeUndefined();
    });

    it('shows the request id of a 503 so the case can be found in the logs', async () => {
      const { host } = await open('/accounting', {
        accounting: { error: true, failure: apiError(503, 'DEPENDENCY_UNAVAILABLE', 'req-7') },
      });

      expect(host.textContent).toContain('El servicio no está disponible');
      expect(host.querySelector('app-accounting-load-error .reference')?.textContent).toContain(
        'req-7',
      );
    });

    it('says so when the student has no courses', async () => {
      const { host } = await open('/accounting', { courses: [] });

      expect(host.textContent).toContain('Sin cursos');
    });

    it('asks the ledgers for the picked course over the default three months', async () => {
      const { asked } = await open('/accounting');

      expect(asked.coins()?.courseId).toBe(first.courseId);
      expect(asked.coins()?.size).toBe(100);
      expect(asked.lives()?.courseId).toBe(first.courseId);
      expect(daysAgo(asked.coins()?.from)).toBeGreaterThan(85);
      expect(daysAgo(asked.coins()?.from)).toBeLessThan(95);
    });

    it('moves the requested window when the period changes', async () => {
      const { asked, harness } = await open('/accounting');

      harness.fixture.debugElement
        .queryAll(By.directive(GenericSelect))[1]
        .triggerEventHandler('valueChange', '1');
      harness.detectChanges();

      expect(daysAgo(asked.coins()?.from)).toBeGreaterThan(27);
      expect(daysAgo(asked.coins()?.from)).toBeLessThan(32);
    });

    /** Picks a period through the native select of the movements list, as the student does. */
    const pickPeriod = (host: HTMLElement, value: string): void => {
      const select = host.querySelectorAll<HTMLSelectElement>('app-wallet-movements select')[1];
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    /** Types a day into the "from" (0) or "to" (1) date input of the movements list. */
    const typeDay = (host: HTMLElement, index: number, value: string): void => {
      const input = host.querySelectorAll<HTMLInputElement>(
        'app-wallet-movements input[type="date"]',
      )[index];
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const notice = (host: HTMLElement): string =>
      host.querySelector('app-wallet-movements .notice')?.textContent ?? '';

    it('asks both ledgers for the custom range once both days are picked', async () => {
      const { asked, harness, host } = await open('/accounting');

      pickPeriod(host, 'custom');
      harness.detectChanges();
      expect(asked.coins()).toBeUndefined();
      expect(asked.lives()).toBeUndefined();
      expect(notice(host)).toContain('Elegí las dos fechas');

      typeDay(host, 0, '2026-09-01');
      typeDay(host, 1, '2026-09-30');
      harness.detectChanges();

      expect(asked.coins()).toEqual({
        courseId: first.courseId,
        size: 100,
        from: new Date(2026, 8, 1).toISOString(),
        to: new Date(2026, 9, 1).toISOString(),
      });
      expect(asked.lives()).toEqual(asked.coins());
      expect(notice(host)).toBe('');
    });

    it('asks for nothing while the custom range is inverted', async () => {
      const { asked, harness, host } = await open('/accounting');

      pickPeriod(host, 'custom');
      harness.detectChanges();
      typeDay(host, 0, '2026-10-02');
      typeDay(host, 1, '2026-10-01');
      harness.detectChanges();

      expect(asked.coins()).toBeUndefined();
      expect(notice(host)).toContain('anterior o igual');
    });

    it('asks for nothing while the year of a day is still being typed', async () => {
      const { asked, harness, host } = await open('/accounting');

      pickPeriod(host, 'custom');
      harness.detectChanges();
      typeDay(host, 0, '0002-01-01');
      typeDay(host, 1, '2026-09-30');
      harness.detectChanges();

      expect(asked.coins()).toBeUndefined();
      expect(notice(host)).toContain('Elegí las dos fechas');
    });

    it('asks for nothing when the range ends after today', async () => {
      const { asked, harness, host } = await open('/accounting');
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const day = (date: Date): string =>
        [
          date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, '0'),
          String(date.getDate()).padStart(2, '0'),
        ].join('-');

      pickPeriod(host, 'custom');
      harness.detectChanges();
      typeDay(host, 0, '2026-09-01');
      typeDay(host, 1, day(tomorrow));
      harness.detectChanges();

      expect(asked.coins()).toBeUndefined();
      expect(notice(host)).toContain('posterior a hoy');
    });

    it('reloads both ledgers from the retry of a failed movements request', async () => {
      const { host, coins, lives } = await open('/accounting', { coinsState: { error: true } });
      const movements = host.querySelector<HTMLElement>('app-wallet-movements')!;

      expect(movements.textContent).toContain('No pudimos cargar tus movimientos');
      button(movements, 'Reintentar')?.click();

      expect(coins.reload).toHaveBeenCalledTimes(1);
      expect(lives.reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('equipment', () => {
    const [base] = COURSES_FIXTURE;
    const item = (id: string, name: string, instanceIds: string[]): AccountingItem => ({
      id,
      name,
      icon: 'star',
      scope: 'ALL',
      quantity: instanceIds.length,
      instanceIds,
    });
    const shield = item('shield', 'Escudo', ['s-1', 's-2']);
    const book = item('book', 'Libro', ['b-1']);
    const course: CourseAccounting = {
      ...base,
      equippedItems: [book],
      unlockedItems: [shield],
      reservedItems: [],
    };
    const url = '/accounting/inventory?course=' + course.courseId;
    const inventory = (harness: RouterTestingHarness): EconomyInventoryComponent =>
      harness.fixture.debugElement.query(By.directive(EconomyInventoryComponent))
        .componentInstance as EconomyInventoryComponent;
    const callout = (host: HTMLElement): string =>
      host.querySelector('app-economy-inventory .status generic-callout')?.textContent?.trim() ??
      '';

    it('equips one unit by sending the complete selection, then rereads the inventory', async () => {
      const opened = await open(url, { courses: [course] });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();

      expect(opened.replaceMyEquipment).toHaveBeenCalledWith(course.courseId, ['b-1', 's-1']);
      expect(opened.accounting.reloadItems).toHaveBeenCalled();
      expect(opened.accounting.reload).not.toHaveBeenCalled();
      expect(opened.summary.reload).toHaveBeenCalled();
      expect(callout(opened.host)).toBe('Equipaste Escudo.');
    });

    it('unequips one unit by sending the selection without it', async () => {
      const opened = await open(url, { courses: [course] });

      inventory(opened.harness).unequip.emit(book);
      opened.harness.detectChanges();

      expect(opened.replaceMyEquipment).toHaveBeenCalledWith(course.courseId, []);
      expect(callout(opened.host)).toBe('Quitaste Libro de la maleta.');
    });

    it('explains a rejected unit instead of claiming it was equipped', async () => {
      const opened = await open(url, {
        courses: [course],
        equip: () =>
          of({
            equipped: ['b-1'],
            unequipped: [],
            rejected: [{ itemInstanceId: 's-1', reason: 'ITEM_NOT_AVAILABLE' }],
          }),
      });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();

      expect(callout(opened.host)).toBe('No se pudo equipar Escudo: ya no está disponible.');
    });

    it('explains an inactive account and does not reload', async () => {
      const opened = await open(url, {
        courses: [course],
        equip: () => throwError(() => apiError(409, 'ACCOUNT_INACTIVE', 'req-1')),
      });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();

      expect(callout(opened.host)).toContain('Tu cuenta de este curso está inactiva');
      expect(opened.accounting.reloadItems).not.toHaveBeenCalled();
    });

    it('gives the request id when the save fails for another reason', async () => {
      const opened = await open(url, {
        courses: [course],
        equip: () => throwError(() => apiError(500, 'INTERNAL_ERROR', 'req-9')),
      });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();

      expect(callout(opened.host)).toContain('Código de consulta: req-9.');
    });

    it('never asks Accounting to unequip an item that is not equipped', async () => {
      const opened = await open(url, { courses: [course] });

      inventory(opened.harness).unequip.emit(shield);
      opened.harness.detectChanges();

      expect(opened.replaceMyEquipment).not.toHaveBeenCalled();
      expect(callout(opened.host)).toBe('');
    });

    it('stops at the most instances Accounting accepts, with its own message', async () => {
      const full = item(
        'full',
        'Lleno',
        Array.from({ length: 50 }, (_, i) => 'f-' + i),
      );
      const opened = await open(url, { courses: [{ ...course, equippedItems: [full] }] });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();

      expect(opened.replaceMyEquipment).not.toHaveBeenCalled();
      expect(callout(opened.host)).toBe(
        'Ya tenés 50 ítems equipados, el máximo. Quitá uno para equipar otro.',
      );
    });

    it('drops the answer of a course the student already left', async () => {
      const pending = new Subject<BackendEquipSelection>();
      const other: CourseAccounting = { ...course, courseId: 'other-course', courseName: 'Otro' };
      const opened = await open(url, { courses: [course, other], equip: () => pending });

      inventory(opened.harness).equip.emit(shield);
      await opened.harness.navigateByUrl('/accounting/inventory?course=' + other.courseId);
      opened.harness.detectChanges();
      pending.next({ equipped: ['b-1', 's-1'], unequipped: [], rejected: [] });
      pending.complete();
      opened.harness.detectChanges();

      expect(opened.accounting.reloadItems).not.toHaveBeenCalled();
      expect(callout(opened.host)).toBe('');
    });

    it('sends one selection at a time and disables the inventory meanwhile', async () => {
      const pending = new Subject<BackendEquipSelection>();
      const opened = await open(url, { courses: [course], equip: () => pending });

      inventory(opened.harness).equip.emit(shield);
      opened.harness.detectChanges();
      inventory(opened.harness).equip.emit(shield);

      expect(opened.replaceMyEquipment).toHaveBeenCalledTimes(1);
      expect(inventory(opened.harness).saving()).toBe(true);

      pending.next({ equipped: ['b-1', 's-1'], unequipped: [], rejected: [] });
      pending.complete();
      opened.harness.detectChanges();

      expect(inventory(opened.harness).saving()).toBe(false);
    });
  });
});
