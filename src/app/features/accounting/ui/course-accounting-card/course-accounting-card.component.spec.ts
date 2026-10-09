import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { USER_ACCOUNTING_MOCK } from '../../data-access/accounting.mock';
import { EquipItemRequest, EquippedSlotRef } from '../../data-access/accounting.models';
import { EquippedItemsGroupComponent } from '../equipped-items-group/equipped-items-group.component';
import { CourseAccountingCardComponent } from './course-accounting-card.component';

describe('CourseAccountingCardComponent', () => {
  let fixture: ComponentFixture<CourseAccountingCardComponent>;
  let host: HTMLElement;
  const course = USER_ACCOUNTING_MOCK.courses[0];

  const groupAt = (index: number): EquippedItemsGroupComponent =>
    fixture.debugElement.queryAll(By.directive(EquippedItemsGroupComponent))[index]
      .componentInstance as EquippedItemsGroupComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseAccountingCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseAccountingCardComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
  });

  it('renders header, challenge types, level and the three accounting sectors', () => {
    expect(host.querySelector('generic-title')?.textContent).toContain('ANGULAR AVANZADO');
    const kinds = Array.from(host.querySelectorAll('.kinds generic-badge')).map(b =>
      b.textContent?.trim(),
    );
    expect(kinds).toEqual(['Prácticos', 'Teóricos', 'LLM']);
    expect(host.querySelector('generic-level-badge')?.getAttribute('aria-label')).toBe('Niv. 8');
    expect(host.querySelector('.xp-total')?.textContent).toContain('4.540');
    expect(host.querySelectorAll('.sector').length).toBe(3);
    expect(host.querySelectorAll('app-equipped-items-group').length).toBe(3);
    expect(host.querySelector('.hint')?.textContent).toContain('Arrastrá items para equipar');
  });

  const carousels = (): HTMLElement[] =>
    Array.from(host.querySelectorAll<HTMLElement>('app-available-items-carousel'));
  const itemLabels = (carousel: HTMLElement): (string | null)[] =>
    Array.from(carousel.querySelectorAll('.draggable .tile')).map(tile =>
      tile.getAttribute('aria-label'),
    );

  it('splits Disponibles into Generales, Prácticos, Teóricos and LLM', () => {
    const titles = carousels().map(c => c.querySelector('generic-badge')?.textContent?.trim());
    expect(titles).toEqual(['Generales', 'Prácticos', 'Teóricos', 'LLM']);
    expect(host.querySelector('.equipped')?.textContent).not.toContain('Generales');
    expect(carousels()[0].textContent).toContain('Se pueden equipar en cualquier categoría');
  });

  it('lists only items with available units, with their available quantity', () => {
    // Angular mock generales: star x2 (1 equipped), chest, potion x3, shield; scroll and medal fully equipped.
    const [general, , theoretical] = carousels();
    const labels = itemLabels(general);
    expect(labels.length).toBe(3);
    expect(labels[0]).toContain('Estrella de bonus');

    const badges = Array.from(general.querySelectorAll('generic-badge.quantity')).map(badge =>
      badge.textContent?.trim(),
    );
    expect(badges).toEqual(['x3']);
    expect(itemLabels(theoretical).map(label => label?.split(':')[0])).toEqual([
      'Libro de Signals',
      'Apunte',
    ]);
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

    expect(itemLabels(carousels()[0]).some(label => label?.includes('Estrella de bonus'))).toBe(
      false,
    );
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
