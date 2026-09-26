import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { USER_INVENTORY_MOCK } from '../../data-access/inventory.mock';
import { EquipItemRequest, EquippedSlotRef } from '../../data-access/inventory.models';
import { EquippedItemsGroupComponent } from '../equipped-items-group/equipped-items-group.component';
import { CourseInventoryCardComponent } from './course-inventory-card.component';

describe('CourseInventoryCardComponent', () => {
  let fixture: ComponentFixture<CourseInventoryCardComponent>;
  let host: HTMLElement;
  const course = USER_INVENTORY_MOCK.courses[0];

  const groupAt = (index: number): EquippedItemsGroupComponent =>
    fixture.debugElement.queryAll(By.directive(EquippedItemsGroupComponent))[index]
      .componentInstance as EquippedItemsGroupComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseInventoryCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseInventoryCardComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
  });

  it('renders header, challenge types, level and the three inventory sectors', () => {
    expect(host.querySelector('generic-title')?.textContent).toContain('ANGULAR AVANZADO');
    const kinds = Array.from(host.querySelectorAll('.kinds generic-badge')).map(b =>
      b.textContent?.trim(),
    );
    expect(kinds).toEqual(['Prácticos', 'Teóricos', 'LLM']);
    expect(host.querySelector('.stats')?.textContent).toContain('NIV. 8');
    expect(host.querySelectorAll('.sector').length).toBe(3);
    expect(host.querySelectorAll('app-equipped-items-group').length).toBe(3);
    expect(host.querySelector('.hint')?.textContent).toContain('Arrastrá items para equipar');
  });

  it('lists only items with available units, with their available quantity', () => {
    // Angular mock: owned star x2 (1 equipped), book, chest, potion x3; the rest fully equipped.
    const labels = Array.from(host.querySelectorAll('.unlocked-grid .draggable .tile')).map(tile =>
      tile.getAttribute('aria-label'),
    );
    expect(labels.length).toBe(4);
    expect(labels[0]).toContain('Estrella de bonus');

    const badges = Array.from(host.querySelectorAll('.unlocked-grid generic-badge.quantity')).map(
      badge => badge.textContent?.trim(),
    );
    expect(badges).toEqual(['x3']);
  });

  it('hides an item once all its units are equipped', () => {
    const star = course.unlockedItems[1];
    fixture.componentRef.setInput('course', {
      ...course,
      equippedItems: course.equippedItems.map(group =>
        group.challengeType === 'theoretical'
          ? { ...group, slots: [group.slots[0], star, null] }
          : group,
      ),
    });
    fixture.detectChanges();

    const labels = Array.from(host.querySelectorAll('.unlocked-grid .draggable .tile')).map(tile =>
      tile.getAttribute('aria-label'),
    );
    expect(labels.some(label => label?.includes('Estrella de bonus'))).toBe(false);
  });

  it('emits an equip request with the target slot', () => {
    const emitted: EquipItemRequest[] = [];
    fixture.componentInstance.equip.subscribe(request => emitted.push(request));

    groupAt(1).itemDropped.emit({
      item: { ...course.unlockedItems[6], availableQuantity: 1 },
      slotIndex: 2,
    });

    expect(emitted).toEqual([
      { courseId: course.courseId, challengeType: 'theoretical', slotIndex: 2, itemId: 'ang-7' },
    ]);
  });

  it('emits an unequip request for the slot', () => {
    const emitted: EquippedSlotRef[] = [];
    fixture.componentInstance.unequip.subscribe(ref => emitted.push(ref));

    groupAt(0).unequip.emit(1);

    expect(emitted).toEqual([
      { courseId: course.courseId, challengeType: 'practical', slotIndex: 1 },
    ]);
  });
});
