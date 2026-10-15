import { CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericInput } from '@2026-p4-fe/ui';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { EconomyInventoryComponent } from './economy-inventory.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('EconomyInventoryComponent', () => {
  let fixture: ComponentFixture<EconomyInventoryComponent>;
  let host: HTMLElement;
  const [course] = COURSES_FIXTURE;

  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');
  const labels = (selector: string): string[] =>
    Array.from(host.querySelectorAll(`${selector} generic-item-tile button`)).map(
      tile => tile.getAttribute('title') ?? '',
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [EconomyInventoryComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyInventoryComponent);
    host = fixture.nativeElement as HTMLElement;
    show(course);
  });

  it('names the backpack after the course and counts the equipped units', () => {
    expect(text()).toContain('Maleta de Angular Avanzado');
    expect(text()).toContain('3 ítems equipados');
  });

  it('shows the equipped items grouped by scope', () => {
    const groups = Array.from(host.querySelectorAll('.equipped')).map(group => ({
      scope: group.querySelector('generic-badge')?.textContent?.trim(),
      items: Array.from(group.querySelectorAll('generic-item-tile button')).map(t =>
        t.getAttribute('title'),
      ),
    }));

    expect(groups).toEqual([
      { scope: 'Todos los desafíos', items: ['Pergamino de pistas', 'Medalla de oratoria'] },
      { scope: 'Teóricos', items: ['Reloj de prórroga'] },
    ]);
  });

  it('shows the items a challenge in progress reserved, apart from the rest', () => {
    expect(text()).toContain('En uso en un desafío');
    expect(labels('.reserved')).toEqual(['Escudo · 1/2 usos']);
  });

  it('hides the reserved block when nothing is reserved', () => {
    show({ ...course, reservedItems: [] });

    expect(host.querySelector('.reserved')).toBeNull();
  });

  it('says so when nothing is equipped', () => {
    show({ ...course, equippedItems: [] });

    expect(text()).toContain('Todavía no equipaste ítems en este curso.');
  });

  it('joins the backpack and the available items in one drag and drop group', () => {
    const group = fixture.debugElement.query(By.directive(CdkDropListGroup));
    expect((group.nativeElement as HTMLElement).classList.contains('inventory')).toBe(true);
    // The backpack plus one drop list per scope carousel, all inside the same group.
    expect(group.queryAll(By.directive(CdkDropList)).length).toBeGreaterThan(1);
    expect(host.querySelector('.backpack .zone.cdk-drop-list')).not.toBeNull();
    expect(host.querySelectorAll('.zone .slot.cdk-drag').length).toBe(3);
    expect(text()).not.toContain('todavía no está disponible');
    expect(text()).toContain('Arrastrá un ítem a la maleta o usá Equipar.');
  });

  it('never lets a reserved item move', () => {
    expect(host.querySelector('.reserved .cdk-drag, .reserved generic-button')).toBeNull();
  });

  it('gives every equipped item a labelled remove button that emits unequip', () => {
    const removed: AccountingItem[] = [];
    fixture.componentInstance.unequip.subscribe(item => removed.push(item));

    const button = host.querySelector<HTMLButtonElement>('.zone .slot generic-button button');
    expect(button?.getAttribute('aria-label')).toBe('Quitar Pergamino de pistas de la maleta');
    button?.click();

    expect(removed.map(item => item.name)).toEqual(['Pergamino de pistas']);
  });

  it('ignores an available item dropped from another carousel: it was never equipped', () => {
    const removed: AccountingItem[] = [];
    fixture.componentInstance.unequip.subscribe(item => removed.push(item));

    fixture.componentInstance.requestUnequip(course.unlockedItems[0]);

    expect(removed).toEqual([]);
  });

  it('emits equip when an available item asks for it', () => {
    const equipped: AccountingItem[] = [];
    fixture.componentInstance.equip.subscribe(item => equipped.push(item));

    host.querySelector<HTMLButtonElement>('.catalog .item generic-button button')?.click();

    expect(equipped.length).toBe(1);
  });

  it('equips what is dropped into the backpack from another list, and nothing else', () => {
    const equipped: AccountingItem[] = [];
    fixture.componentInstance.equip.subscribe(item => equipped.push(item));
    const [item] = course.unlockedItems;
    const drop = (sameList: boolean): CdkDragDrop<unknown, unknown, AccountingItem> => {
      const container = {};
      return {
        container,
        previousContainer: sameList ? container : {},
        item: { data: item },
      } as unknown as CdkDragDrop<unknown, unknown, AccountingItem>;
    };

    fixture.componentInstance.onBackpackDrop(drop(true));
    fixture.componentInstance.onBackpackDrop(drop(false));

    expect(equipped).toEqual([item]);
  });

  it('disables every control and says so while a selection is saved', () => {
    const asked: AccountingItem[] = [];
    fixture.componentInstance.equip.subscribe(item => asked.push(item));
    fixture.componentInstance.unequip.subscribe(item => asked.push(item));
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();

    const buttons = Array.from(
      host.querySelectorAll<HTMLButtonElement>(
        '.zone generic-button button, .catalog .item button',
      ),
    );
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every(button => button.disabled)).toBe(true);
    expect(text()).toContain('Guardando tu equipamiento...');

    fixture.componentInstance.requestEquip(course.unlockedItems[0]);
    fixture.componentInstance.requestUnequip(course.equippedItems[0]);
    expect(asked).toEqual([]);
  });

  it('shows the outcome of the last change in a callout', () => {
    fixture.componentRef.setInput('feedback', { tone: 'success', text: 'Equipaste Libro.' });
    fixture.detectChanges();

    expect(host.querySelector('.status generic-callout')?.textContent).toContain(
      'Equipaste Libro.',
    );
  });

  it('narrows the available items with the search', () => {
    const all = labels('.catalog');
    expect(all.length).toBeGreaterThan(1);

    fixture.debugElement
      .query(By.directive(GenericInput))
      .triggerEventHandler('valueChange', 'cofre');
    fixture.detectChanges();

    expect(labels('.catalog')).toEqual(['Cofre sorpresa']);
  });

  it('only adds a carousel for items of an unknown scope when there are some', () => {
    const badges = (): string[] =>
      Array.from(host.querySelectorAll('app-available-items-carousel generic-badge')).map(
        b => b.textContent?.trim() ?? '',
      );
    expect(badges()).not.toContain('Otro alcance');

    show({
      ...course,
      unlockedItems: [
        { id: 'x', name: 'Misterio', art: { kind: 'chest', tier: 1 }, scope: 'OTHER', quantity: 1 },
      ],
    });

    expect(badges()).toContain('Otro alcance');
  });

  it('warns that equipped items of a scope Accounting does not apply yet are never used', () => {
    show({
      ...course,
      equippedItems: [
        { id: 'n', name: 'Nota', art: { kind: 'chest', tier: 1 }, scope: 'NO_EXAMS', quantity: 1 },
        { id: 'a', name: 'Pergamino', art: { kind: 'chest', tier: 1 }, scope: 'ALL', quantity: 1 },
      ],
    });

    const warnings = Array.from(host.querySelectorAll('.equipped .meta')).map(
      p => p.textContent?.trim() ?? '',
    );
    expect(warnings).toEqual(['Todavía no se usan en ningún desafío']);
  });

  it('says so when the student has no available item', () => {
    show({ ...course, unlockedItems: [] });

    expect(text()).toContain('No tenés ítems disponibles en este curso.');
  });
});
