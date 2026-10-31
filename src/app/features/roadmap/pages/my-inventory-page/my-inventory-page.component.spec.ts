import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Component, computed, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type {
  BackendEquipSelection,
  BackendEquipSelectionItem,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import type {
  CourseAccounting,
  CourseRef,
} from '../../../accounting/data-access/accounting.models';
import {
  CourseAccountingService,
  type CourseAccountingRef,
} from '../../../accounting/data-access/course-accounting.service';
import { EconomyInventoryComponent } from '../../../accounting/ui/economy-inventory/economy-inventory.component';
import { MyInventoryPageComponent } from './my-inventory-page.component';

/** Course id carried by the route under test. */
const ROUTED_COURSE_ID = '20000000-0000-4000-8000-000000000002';

/** A second routed id, proving the page follows the route instead of a constant. */
const OTHER_COURSE_ID = '40000000-0000-4000-8000-000000000004';

/** The accounting the page hands to the backpack; its content is the backpack's business. */
const LOADED = { courseId: ROUTED_COURSE_ID } as unknown as CourseAccounting;

const row = (itemInstanceId: string): BackendEquipSelectionItem => ({
  itemInstanceId,
  row: 'PRACTICAL',
});

/** The wallet backpack, replaced by its inputs and output: it has its own tests. */
@Component({ selector: 'app-economy-inventory', template: '' })
class BackpackStub {
  readonly course = input.required<CourseAccounting>();
  readonly saving = input(false);
  readonly saveError = input<string | null>(null);
  readonly selectionChange = output<BackendEquipSelectionItem[]>();
}

describe('MyInventoryPageComponent', () => {
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let sessionRole: string | undefined;
  let enrolledIn: string[];
  let enrollmentsRead: boolean;
  let enrollmentsError: unknown;
  let loaded: ReturnType<typeof signal<CourseAccounting | undefined>>;
  let accountingError: ReturnType<typeof signal<unknown>>;
  let askedFor: (string | undefined)[];
  let reloads: number;
  let itemReloads: number;
  let applied: BackendEquipSelectionItem[][];
  let saveAnswer: Observable<BackendEquipSelection>;
  let saves: { courseId: string; items: BackendEquipSelectionItem[] }[];

  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({ course: ROUTED_COURSE_ID }));
    sessionRole = 'student';
    enrolledIn = [ROUTED_COURSE_ID, OTHER_COURSE_ID];
    enrollmentsRead = true;
    enrollmentsError = undefined;
    loaded = signal<CourseAccounting | undefined>(LOADED);
    accountingError = signal<unknown>(undefined);
    askedFor = [];
    reloads = 0;
    itemReloads = 0;
    applied = [];
    saveAnswer = of({ equipped: ['u-1'], items: [row('u-1')], unequipped: [], rejected: [] });
    saves = [];

    await TestBed.configureTestingModule({
      imports: [MyInventoryPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: CourseAccountingService,
          useValue: {
            enrollments: {
              hasValue: (): boolean => enrollmentsRead,
              error: (): unknown => enrollmentsError,
              reload: (): void => undefined,
            },
            courses: (): CourseRef[] =>
              enrolledIn.map(courseId => ({ courseId }) as unknown as CourseRef),
            courseAccounting: (courseId: () => string | undefined): CourseAccountingRef => ({
              value: computed((): CourseAccounting | undefined => {
                askedFor.push(courseId());
                return courseId() ? loaded() : undefined;
              }),
              isLoading: computed((): boolean => false),
              error: computed((): unknown => accountingError()),
              accountingError: computed((): unknown => accountingError()),
              noCourse: computed((): boolean => false),
              reload: (): void => {
                reloads++;
              },
              applyEquipped: (items: readonly BackendEquipSelectionItem[]): void => {
                applied.push([...items]);
              },
              reloadItems: (): void => {
                itemReloads++;
              },
            }),
          },
        },
        {
          provide: AccountingApiService,
          useValue: {
            replaceMyEquipment: (
              courseId: string,
              items: readonly BackendEquipSelectionItem[],
            ): Observable<BackendEquipSelection> => {
              saves.push({ courseId, items: [...items] });
              return saveAnswer;
            },
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams,
            snapshot: { queryParamMap: queryParams.value },
          },
        },
        { provide: AuthService, useValue: { roles: (): string | undefined => sessionRole } },
      ],
    })
      .overrideComponent(MyInventoryPageComponent, {
        remove: { imports: [EconomyInventoryComponent] },
        add: { imports: [BackpackStub] },
      })
      .compileComponents();
  });

  function render(
    course: string | null = ROUTED_COURSE_ID,
  ): ComponentFixture<MyInventoryPageComponent> {
    queryParams.next(convertToParamMap(course ? { course } : {}));
    const fixture = TestBed.createComponent(MyInventoryPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('returns the student to the archipelago of the inventory course', () => {
    const fixture = render();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
    ).toBe(`/roadmap/play/${ROUTED_COURSE_ID}`);
  });

  it('preserves roadmap/group selection on return and ignores arbitrary destinations', () => {
    const fixture = render();
    queryParams.next(
      convertToParamMap({
        course: ROUTED_COURSE_ID,
        roadmap: 'r-2',
        group: 'g-2',
        returnTo: 'https://outside.invalid',
      }),
    );
    fixture.detectChanges();
    const href = (fixture.nativeElement as HTMLElement)
      .querySelector('.bar a')!
      .getAttribute('href')!;
    expect(href).toBe(`/roadmap/play/${ROUTED_COURSE_ID}?roadmap=r-2&group=g-2`);
    expect(href).not.toContain('outside.invalid');
  });

  it('updates the return course when the same inventory page changes course', () => {
    const fixture = render();
    queryParams.next(convertToParamMap({ course: 'cohort-next' }));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
    ).toBe('/roadmap/play/cohort-next');
  });

  it('returns to the same organization without losing roadmap or group selection', () => {
    const url = vi
      .spyOn(TestBed.inject(Router), 'url', 'get')
      .mockReturnValue('/o/tup/roadmap/student/inventory');
    try {
      const fixture = render();
      queryParams.next(
        convertToParamMap({ course: ROUTED_COURSE_ID, roadmap: 'r-2', group: 'g-2' }),
      );
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
      ).toBe(`/o/tup/roadmap/play/${ROUTED_COURSE_ID}?roadmap=r-2&group=g-2`);
    } finally {
      url.mockRestore();
    }
  });

  it.each(['no-course', 'not-student'] as const)(
    'returns %s sessions to course selection',
    state => {
      if (state === 'not-student') sessionRole = 'teacher';
      const fixture = render(state === 'no-course' ? null : ROUTED_COURSE_ID);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.bar a')?.getAttribute('href'),
      ).toBe('/courses');
    },
  );

  function text(fixture: ComponentFixture<MyInventoryPageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function backpackOf(
    fixture: ComponentFixture<MyInventoryPageComponent>,
  ): BackpackStub | undefined {
    return fixture.debugElement.query(By.directive(BackpackStub))?.componentInstance as
      BackpackStub | undefined;
  }

  it('shows the wallet backpack with the accounting of the routed course', () => {
    const fixture = render();
    expect(backpackOf(fixture)?.course()).toBe(LOADED);
    expect(askedFor).toContain(ROUTED_COURSE_ID);
  });

  it('follows the course id from the route', () => {
    render(OTHER_COURSE_ID);
    expect(askedFor).toContain(OTHER_COURSE_ID);
    expect(askedFor).not.toContain(ROUTED_COURSE_ID);
  });

  it('uses the menu course instead of the current route without navigating', () => {
    queryParams.next(convertToParamMap({ course: ROUTED_COURSE_ID }));
    const fixture = TestBed.createComponent(MyInventoryPageComponent);
    fixture.componentRef.setInput('embeddedCourseId', OTHER_COURSE_ID);
    fixture.detectChanges();
    expect(askedFor).toContain(OTHER_COURSE_ID);
    expect(askedFor).not.toContain(ROUTED_COURSE_ID);
  });

  it('asks to choose a course, and reads nothing, when the route carries none', () => {
    const fixture = render(null);
    expect(text(fixture)).toContain('Elegí un curso para ver tu inventario');
    expect(backpackOf(fixture)).toBeUndefined();
    expect(askedFor.every(id => id === undefined)).toBe(true);
  });

  it('explains the inventory is for students, and reads nothing, outside a student session', () => {
    sessionRole = 'teacher';
    const fixture = render();
    expect(backpackOf(fixture)).toBeUndefined();
    expect(fixture.debugElement.query(By.css('generic-callout'))).not.toBeNull();
    expect(askedFor.every(id => id === undefined)).toBe(true);
  });

  it('says the student is not enrolled when the routed course is not among their courses', () => {
    enrolledIn = [OTHER_COURSE_ID];
    const fixture = render();
    expect(text(fixture)).toContain('No estás inscripto en este curso');
    expect(backpackOf(fixture)).toBeUndefined();
  });

  it('shows a skeleton, announced as busy, while the accounting is not read yet', () => {
    loaded.set(undefined);
    const fixture = render();
    expect(fixture.debugElement.query(By.css('.loading[aria-busy="true"]'))).not.toBeNull();
    expect(backpackOf(fixture)).toBeUndefined();
  });

  it('explains a failed read like the wallet does and reads again on retry', () => {
    loaded.set(undefined);
    accountingError.set(new HttpErrorResponse({ status: 503 }));
    const fixture = render();
    const failure = fixture.debugElement.query(By.css('app-accounting-load-error'));
    expect(failure).not.toBeNull();
    failure.triggerEventHandler('retry');
    expect(reloads).toBe(1);
  });

  describe('equipping', () => {
    it('saves the selection of the backpack, each unit with its row, for the routed course', () => {
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1')]);
      expect(saves).toEqual([{ courseId: ROUTED_COURSE_ID, items: [row('u-1')] }]);
    });

    it('shows what Accounting says is equipped, without reading the inventory again', () => {
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1')]);
      fixture.detectChanges();
      expect(applied).toEqual([[row('u-1')]]);
      expect(itemReloads).toBe(0);
      expect(backpackOf(fixture)?.saving()).toBe(false);
      expect(backpackOf(fixture)?.saveError()).toBeNull();
    });

    it('tells the backpack it is saving until Accounting answers', () => {
      const answer = new Subject<BackendEquipSelection>();
      saveAnswer = answer;
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1')]);
      fixture.detectChanges();
      expect(backpackOf(fixture)?.saving()).toBe(true);
      answer.next({ equipped: [], items: [], unequipped: [], rejected: [] });
      fixture.detectChanges();
      expect(backpackOf(fixture)?.saving()).toBe(false);
    });

    it('says which units Accounting did not equip and keeps what it did', () => {
      saveAnswer = of({
        equipped: ['u-1'],
        items: [row('u-1')],
        unequipped: [],
        rejected: [{ itemInstanceId: 'u-2', reason: 'ITEM_NOT_AVAILABLE' }],
      } as BackendEquipSelection);
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1'), row('u-2')]);
      fixture.detectChanges();
      expect(applied).toEqual([[row('u-1')]]);
      expect(backpackOf(fixture)?.saveError()).toMatch(/^accounting\.inventory\./);
    });

    it('explains a failed save and reads the inventory again to show what is really equipped', () => {
      saveAnswer = throwError(() => new HttpErrorResponse({ status: 500 }));
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1')]);
      fixture.detectChanges();
      expect(backpackOf(fixture)?.saveError()).toBe('accounting.inventory.saveFailed');
      expect(itemReloads).toBe(1);
      expect(applied).toEqual([]);
    });

    it('ignores the answer of a save that ends after the student moved to another course', () => {
      const answer = new Subject<BackendEquipSelection>();
      saveAnswer = answer;
      const fixture = render();
      backpackOf(fixture)?.selectionChange.emit([row('u-1')]);
      queryParams.next(convertToParamMap({ course: OTHER_COURSE_ID }));
      fixture.detectChanges();
      answer.next({ equipped: ['u-1'], items: [row('u-1')], unequipped: [], rejected: [] });
      fixture.detectChanges();
      expect(applied).toEqual([]);
      expect(backpackOf(fixture)?.saving()).toBe(false);
    });
  });
});
