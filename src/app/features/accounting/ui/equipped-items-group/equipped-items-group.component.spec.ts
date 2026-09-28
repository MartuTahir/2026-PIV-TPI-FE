import { CdkDrag } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  AccountingItemType,
  AvailableAccountingItem,
  EquippedItemsGroup,
} from '../../data-access/accounting.models';
import { EquippedItemsGroupComponent } from './equipped-items-group.component';

describe('EquippedItemsGroupComponent', () => {
  let fixture: ComponentFixture<EquippedItemsGroupComponent>;
  let component: EquippedItemsGroupComponent;

  const item = (
    id: string,
    availableQuantity = 1,
    type: AccountingItemType = 'general',
  ): AvailableAccountingItem => ({
    id,
    type,
    name: id,
    icon: 'star',
    quantity: 1,
    availableQuantity,
  });
  const dragOf = (data: AvailableAccountingItem): CdkDrag<AvailableAccountingItem> =>
    ({ data }) as CdkDrag<AvailableAccountingItem>;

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

    expect(host.querySelectorAll('app-accounting-item-slot').length).toBe(3);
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

  it('only accepts items compatible with the row type', () => {
    render({ challengeType: 'practical', slots: [null, null, null] });

    expect(component.canEnter(dragOf(item('g', 1, 'general')))).toBe(true);
    expect(component.canEnter(dragOf(item('p', 1, 'practical')))).toBe(true);
    expect(component.canEnter(dragOf(item('t', 1, 'theoretical')))).toBe(false);
    expect(component.canEnter(dragOf(item('l', 1, 'llm')))).toBe(false);
  });

  it('dims the row during a drag when it is full', () => {
    render({ challengeType: 'practical', slots: [item('a'), item('b'), item('c')] });
    fixture.componentRef.setInput('draggedItem', item('d'));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).toContain('locked');
    expect(host.querySelectorAll('.drop-slot').length).toBe(0);
  });

  it('dims the row during a drag of an incompatible item only', () => {
    const host = render({ challengeType: 'llm', slots: [null, null, null] });

    fixture.componentRef.setInput('draggedItem', item('t', 1, 'theoretical'));
    fixture.detectChanges();
    expect(host.classList).toContain('locked');

    fixture.componentRef.setInput('draggedItem', item('g', 1, 'general'));
    fixture.detectChanges();
    expect(host.classList).not.toContain('locked');

    fixture.componentRef.setInput('draggedItem', null);
    fixture.detectChanges();
    expect(host.classList).not.toContain('locked');
  });
});
