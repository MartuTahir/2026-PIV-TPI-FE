import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, throwError } from 'rxjs';

import { AccountingApiService } from './accounting-http/accounting-api.service';
import { AccountingService } from './accounting.service';
import { getAvailableQuantity } from './accounting-stock';
import { CourseAccounting, AccountingChallengeType } from './accounting.models';

describe('AccountingService', () => {
  let service: AccountingService;
  const ANGULAR = 'course-angular-advanced';

  const course = (id: string): CourseAccounting => {
    const found = service.userAccounting.value()?.courses.find(c => c.courseId === id);
    if (!found) throw new Error(`Course ${id} not found`);
    return found;
  };
  const slotIds = (courseId: string, type: AccountingChallengeType): (string | null)[] =>
    course(courseId)
      .equippedItems.find(g => g.challengeType === type)
      ?.slots.map(slot => slot?.id ?? null) ?? [];
  const available = (itemId: string): number => getAvailableQuantity(course(ANGULAR), itemId);

  beforeEach(async () => {
    // Accounting is unreachable: every course keeps its mock values.
    const unavailable = (): Observable<never> =>
      throwError(() => new HttpErrorResponse({ status: 404 }));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountingApiService,
          useValue: { getMyAccount: unavailable, getMyItems: unavailable },
        },
      ],
    });
    service = TestBed.inject(AccountingService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
  });

  it('consumes available stock when equipping, without touching the owned quantity', () => {
    // Estrella de bonus: owned 2, already equipped once in Prácticos.
    expect(available('ang-2')).toBe(1);

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(true);
    expect(slotIds(ANGULAR, 'theoretical')).toEqual(['ang-3', 'ang-2', null]);
    expect(available('ang-2')).toBe(0);
    expect(course(ANGULAR).unlockedItems.find(i => i.id === 'ang-2')?.quantity).toBe(2);
  });

  it('rejects equipping an item without available units and keeps the state', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    const before = service.userAccounting.value();

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'llm',
      slotIndex: 2,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(false);
    expect(service.userAccounting.value()).toBe(before);
  });

  it('rejects an occupied slot, a duplicate in the row or an item not owned', () => {
    const before = service.userAccounting.value();
    const base = { courseId: ANGULAR, challengeType: 'practical' as const };

    expect(service.equipItem({ ...base, slotIndex: 0, itemId: 'ang-7' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'ang-2' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'node-1' })).toBe(false);
    expect(service.userAccounting.value()).toBe(before);
  });

  it('rejects an item whose type does not match the challenge type', () => {
    const before = service.userAccounting.value();

    // Libro de Signals is theoretical: it cannot go to Prácticos or LLM.
    expect(
      service.equipItem({
        courseId: ANGULAR,
        challengeType: 'practical',
        slotIndex: 2,
        itemId: 'ang-6',
      }),
    ).toBe(false);
    expect(
      service.equipItem({ courseId: ANGULAR, challengeType: 'llm', slotIndex: 2, itemId: 'ang-6' }),
    ).toBe(false);
    expect(service.userAccounting.value()).toBe(before);

    expect(
      service.equipItem({
        courseId: ANGULAR,
        challengeType: 'theoretical',
        slotIndex: 1,
        itemId: 'ang-6',
      }),
    ).toBe(true);
  });

  it('equips a general item in any challenge type', () => {
    // Cofre sorpresa is general.
    expect(
      service.equipItem({ courseId: ANGULAR, challengeType: 'llm', slotIndex: 2, itemId: 'ang-7' }),
    ).toBe(true);
    expect(slotIds(ANGULAR, 'llm')).toEqual(['ang-4', 'ang-5', 'ang-7']);
  });

  it('returns the unit to the available stock when unequipping', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    expect(available('ang-2')).toBe(0);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'theoretical', slotIndex: 1 });
    expect(available('ang-2')).toBe(1);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'practical', slotIndex: 1 });
    expect(available('ang-2')).toBe(2);
    expect(slotIds(ANGULAR, 'practical')).toEqual(['ang-1', null, null]);
  });

  it('ignores unequip on an empty slot', () => {
    expect(
      service.unequipItem({ courseId: 'course-node-api', challengeType: 'llm', slotIndex: 0 }),
    ).toBe(false);
  });
});
