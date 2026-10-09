import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericInput } from '@2026-p4-fe/ui';

import { USER_ACCOUNTING_MOCK } from '../../data-access/accounting.mock';
import type {
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
} from '../../data-access/accounting.models';
import { getAvailableItems } from '../../data-access/accounting-stock';
import { EquippedItemsGroupComponent } from '../equipped-items-group/equipped-items-group.component';
import { EconomyInventoryComponent } from './economy-inventory.component';

describe('EconomyInventoryComponent', () => {
  let fixture: ComponentFixture<EconomyInventoryComponent>;
  let host: HTMLElement;
  const [course] = USER_ACCOUNTING_MOCK.courses;

  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');
  const tiles = (): string[] =>
    Array.from(host.querySelectorAll('.draggable .tile')).map(
      tile => tile.getAttribute('aria-label') ?? '',
    );
  const group = (index: number): { triggerEventHandler: (name: string, event: unknown) => void } =>
    fixture.debugElement.queryAll(By.directive(EquippedItemsGroupComponent))[index];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EconomyInventoryComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyInventoryComponent);
    host = fixture.nativeElement as HTMLElement;
    show(course);
  });

  it('names the backpack after the course and counts the occupied slots', () => {
    expect(text()).toContain('Maleta de Angular Avanzado');
    expect(text()).toContain('5 de 9 ranuras ocupadas');
  });

  it('narrows the available items with the search', () => {
    const all = tiles();
    expect(all.length).toBeGreaterThan(1);

    fixture.debugElement
      .query(By.directive(GenericInput))
      .triggerEventHandler('valueChange', 'cofre');
    fixture.detectChanges();

    const narrowed = tiles();
    expect(narrowed.length).toBeGreaterThan(0);
    expect(narrowed.length).toBeLessThan(all.length);
    expect(narrowed.every(label => label.includes('Cofre'))).toBe(true);
  });

  it('says so when the student has not unlocked any item yet', () => {
    show({ ...course, unlockedItems: [] });

    expect(text()).toContain('Todavía no desbloqueaste ítems en este curso.');
  });

  it('asks to equip the item dropped on a slot of a challenge type', () => {
    const equip = vi.fn<(request: EquipItemRequest) => void>();
    fixture.componentInstance.equip.subscribe(equip);
    const item = getAvailableItems(course)[0];

    group(0).triggerEventHandler('itemDropped', { slotIndex: 2, item });

    expect(equip.mock.calls).toEqual([
      [{ courseId: course.courseId, challengeType: 'practical', slotIndex: 2, itemId: item.id }],
    ]);
  });

  it('asks to unequip a slot of a challenge type', () => {
    const unequip = vi.fn<(ref: EquippedSlotRef) => void>();
    fixture.componentInstance.unequip.subscribe(unequip);

    group(1).triggerEventHandler('unequip', 0);

    expect(unequip.mock.calls).toEqual([
      [{ courseId: course.courseId, challengeType: 'theoretical', slotIndex: 0 }],
    ]);
  });
});
