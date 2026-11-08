import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { CourseAccountingRef } from '../../../accounting/data-access/course-accounting.service';
import type {
  AccountingItem,
  CourseAccounting,
} from '../../../accounting/data-access/accounting.models';
import type { BagSlot, ItemFit } from '../../../accounting/data-access/equip-layout';
import { ChallengeIntroBackpackComponent } from './challenge-intro-backpack.component';

describe('ChallengeIntroBackpackComponent', () => {
  it('shows practical and all-challenges rows and keeps exam eligibility in drag data', () => {
    const item: AccountingItem = {
      id: 'shield',
      name: 'Shield',
      art: { kind: 'shield', tier: 1 },
      scope: 'ALL',
      usableInExams: false,
      quantity: 1,
      instanceIds: ['unit-1'],
      instanceRows: { 'unit-1': 'ALL_CHALLENGES' },
    };
    const course: CourseAccounting = {
      courseId: 'course-1',
      courseName: 'Course',
      backpack: {},
      level: 1,
      coins: 0,
      reservedCoins: 0,
      lives: 1,
      maxLives: 1,
      totalXp: 0,
      currentXp: 0,
      levelXp: 100,
      unlockedItems: [],
      equippedItems: [item],
      reservedItems: [],
    };
    const accounting: CourseAccountingRef = {
      value: signal(course),
      isLoading: signal(false),
      error: signal(undefined),
      accountingError: signal(undefined),
      noCourse: signal(false),
      reload: () => undefined,
      reloadItems: () => undefined,
      applyEquipped: () => undefined,
    };
    TestBed.configureTestingModule({
      imports: [ChallengeIntroBackpackComponent],
      providers: [provideHttpClient(), provideRouter([]), provideFakeI18n()],
    });
    const fixture = TestBed.createComponent(ChallengeIntroBackpackComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('accounting', accounting);
    const counts: number[] = [];
    fixture.componentInstance.equippedCountChange.subscribe(count => counts.push(count));
    fixture.detectChanges();
    expect(counts).toEqual([1]);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = root.querySelectorAll<HTMLElement>('[data-row]');
    expect(Array.from(rows, row => row.dataset['row'])).toEqual(['PRACTICAL', 'ALL_CHALLENGES']);
    const drag = fixture.debugElement.query(By.directive(CdkDrag)).injector.get(CdkDrag) as CdkDrag<
      ItemFit & { from: string; unitId: string }
    >;
    expect(drag.data).toEqual({
      from: 'slot',
      unitId: 'unit-1',
      scope: 'ALL',
      usableInExams: false,
    });
    const drops = fixture.debugElement
      .queryAll(By.directive(CdkDropList))
      .map(element => element.injector.get(CdkDropList) as CdkDropList<BagSlot | undefined>);
    const practical = drops.find(drop => drop.data?.row === 'PRACTICAL');
    const general = drops.find(
      drop => drop.data?.row === 'ALL_CHALLENGES' && drop.data?.index === 1,
    );
    expect(practical?.enterPredicate(drag, practical)).toBe(true);
    expect(general?.enterPredicate(drag, general)).toBe(true);
    drag.data = { ...drag.data, scope: 'PRACTICAL_ONLY' };
    expect(general?.enterPredicate(drag, general)).toBe(false);
  });
});
