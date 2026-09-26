import { CdkDrag } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AvailableInventoryItem, EquippedItemsGroup } from '../../data-access/inventory.models';
import { EquippedItemsGroupComponent } from './equipped-items-group.component';

describe('EquippedItemsGroupComponent', () => {
  let fixture: ComponentFixture<EquippedItemsGroupComponent>;
  let component: EquippedItemsGroupComponent;

  const item = (id: string, availableQuantity = 1): AvailableInventoryItem => ({
    id,
    name: id,
    icon: 'star',
    quantity: 1,
    availableQuantity,
  });
  const dragOf = (data: AvailableInventoryItem): CdkDrag<AvailableInventoryItem> =>
    ({ data }) as CdkDrag<AvailableInventoryItem>;

  const render = (group: EquippedItemsGroup): HTMLElement => {
    fixture.componentRef.setInput('group', group);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EquippedItemsGroupComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EquippedItemsGroupComponent);
    component = fixture.componentInstance;
  });

  it('always renders three slots and one drop target per free slot', () => {
    const host = render({ challengeType: 'practical', slots: [item('a'), null, null] });

    expect(host.querySelectorAll('app-inventory-item-slot').length).toBe(3);
    expect(host.querySelectorAll('.drop-slot').length).toBe(2);
  });

  it('keeps free slots in place (positional slots)', () => {
    const host = render({ challengeType: 'theoretical', slots: [null, item('b'), null] });

    const slots = Array.from(host.querySelectorAll('.slots > *'));
    expect(slots.map(el => el.classList.contains('drop-slot'))).toEqual([true, false, true]);
  });

  it('labels the row with the challenge type badge', () => {
    const host = render({ challengeType: 'llm', slots: [null, null, null] });

    expect(host.querySelector('generic-badge')?.textContent?.trim()).toBe('LLM');
  });

  it('rejects an item already equipped in the same row', () => {
    render({ challengeType: 'practical', slots: [item('a'), null, null] });

    expect(component.canEnter(dragOf(item('b')))).toBe(true);
    expect(component.canEnter(dragOf(item('a')))).toBe(false);
  });

  it('rejects an item without available units', () => {
    render({ challengeType: 'practical', slots: [null, null, null] });

    expect(component.canEnter(dragOf(item('b', 0)))).toBe(false);
  });

  it('emits the slot index when the close button is pressed', () => {
    const host = render({ challengeType: 'practical', slots: [null, item('b'), null] });
    const removed: number[] = [];
    component.unequip.subscribe(index => removed.push(index));

    host.querySelector<HTMLButtonElement>('.remove-btn')?.click();

    expect(removed).toEqual([1]);
  });

  it('dims the row during a drag when it is full', () => {
    render({ challengeType: 'practical', slots: [item('a'), item('b'), item('c')] });
    fixture.componentRef.setInput('dragActive', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).toContain('locked');
    expect(host.querySelectorAll('.drop-slot').length).toBe(0);
  });
});
