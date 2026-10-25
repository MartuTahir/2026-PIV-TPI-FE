import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type { AccountingItem } from '../../data-access/accounting.models';
import { EQUIPPABLE_EFFECTS, SLOTS_PER_ROW } from '../../data-access/equip-layout';
import type { BagSlot } from '../../data-access/equip-layout';
import { InventorySuitcaseComponent } from './inventory-suitcase.component';
import type { SuitcaseRow } from './inventory-suitcase.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const BOOK: AccountingItem = {
  id: 'i1',
  scope: 'PRACTICAL_ONLY',
  name: 'Libro',
  art: { kind: 'shield', tier: 1 },
  quantity: 1,
};

/** One practical row: the book in the first slot, the second free and chosen. */
const ROWS: SuitcaseRow[] = [
  {
    row: 'PRACTICAL_ONLY',
    section: ITEM_SCOPE_SECTIONS[0],
    filled: true,
    cells: [
      {
        id: 'u1',
        item: BOOK,
        label: 'Libro',
        state: 'empty',
        chosen: false,
        picked: false,
        spare: false,
      },
      {
        id: null,
        item: null,
        label: 'Libre',
        state: 'ready',
        chosen: true,
        picked: false,
        spare: false,
      },
    ],
  },
];

describe('InventorySuitcaseComponent', () => {
  let fixture: ComponentFixture<InventorySuitcaseComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [InventorySuitcaseComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(InventorySuitcaseComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('label', 'Maleta de Angular');
    fixture.componentRef.setInput('backpack', { emblemText: 'AN' });
    fixture.componentRef.setInput('usedLabel', '1 de 2 espacios usados');
    fixture.componentRef.setInput('used', 1);
    fixture.componentRef.setInput('capacity', 2);
    fixture.componentRef.setInput('rows', ROWS);
    fixture.componentRef.setInput('canEnter', () => true);
    fixture.detectChanges();
  });

  it('is a region named after the backpack, with one mark per slot lit for the ones in use', () => {
    expect(host.getAttribute('role')).toBe('region');
    expect(host.getAttribute('aria-label')).toBe('Maleta de Angular');
    expect(host.querySelectorAll('.slot-meter i').length).toBe(2);
    expect(host.querySelectorAll('.slot-meter i.on').length).toBe(1);
  });

  it('explains beside the slots in use which equipped items a challenge uses', () => {
    const helps = Array.from(host.querySelectorAll('app-help-hint button[aria-haspopup]')).map(
      button => button.getAttribute('aria-label'),
    );

    expect(helps).toContain('Ayuda: Cuáles se usan en un desafío');
  });

  it('says a challenge uses up to one item per equippable effect, as many as the slots of a row', () => {
    Array.from(host.querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'))
      .find(button => button.getAttribute('aria-label') === 'Ayuda: Cuáles se usan en un desafío')
      ?.click();
    fixture.detectChanges();

    expect(document.body.textContent).toContain(
      `el profesor permite hasta ${EQUIPPABLE_EFFECTS.length}, o ninguno.`,
    );
    expect(SLOTS_PER_ROW).toBe(EQUIPPABLE_EFFECTS.length);
  });

  it('draws the unit of a filled slot and rings the chosen free one', () => {
    const drops = host.querySelectorAll('.drop');

    expect(drops[0].querySelector('app-accounting-item-slot')).not.toBeNull();
    expect(drops[1].classList.contains('chosen')).toBe(true);
  });

  it('reports a free slot pressed, with its row and position', () => {
    const chosen: BagSlot[] = [];
    fixture.componentInstance.chosen.subscribe(slot => chosen.push(slot));

    host.querySelector<HTMLElement>('.drop:nth-child(2) generic-item-slot')?.click();

    expect(chosen).toEqual([{ row: 'PRACTICAL_ONLY', index: 1 }]);
  });

  it('shows what it has to say under the slots', () => {
    fixture.componentRef.setInput('status', 'Elegiste un espacio de Prácticos.');
    fixture.detectChanges();

    expect(host.querySelector('.target')?.textContent).toContain('Elegiste un espacio');
  });
});
