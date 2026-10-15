import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericSearchField } from '@2026-p4-fe/ui';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { CourseAccounting } from '../../data-access/accounting.models';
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

  it('is read only: no drag and drop and no unequip button', () => {
    expect(host.querySelector('[cdkdrag], .cdk-drag, .cdk-drop-list')).toBeNull();
    expect(host.querySelector('.tpi-slot-x')).toBeNull();
    expect(text()).toContain('todavía no está disponible');
  });

  it('shows an empty compartment for a main scope with nothing equipped', () => {
    const empty = Array.from(host.querySelectorAll('.compartment:not(.equipped)'));

    expect(empty.map(c => c.querySelector('generic-badge')?.textContent?.trim())).toEqual([
      'Prácticos',
    ]);
    expect(empty[0].querySelector('generic-item-slot button')?.getAttribute('aria-label')).toBe(
      'Sin ítems equipados en Prácticos',
    );
  });

  it('narrows each group of available items with its own search', () => {
    const searchGroup = (index: number, query: string): void => {
      fixture.debugElement
        .queryAll(By.directive(GenericSearchField))
        [index].triggerEventHandler('valueChange', query);
      fixture.detectChanges();
    };
    const before = labels('.catalog');
    expect(before.length).toBeGreaterThan(1);

    searchGroup(1, 'checklist');

    expect(labels('.catalog')).toEqual(before.filter(name => name !== 'Caja de herramientas'));

    searchGroup(1, 'zzz');

    expect(text()).toContain('Ningún ítem coincide con "zzz".');
  });

  it('explains the item the student picks', () => {
    host.querySelector<HTMLButtonElement>('.catalog generic-item-tile button')?.click();
    fixture.detectChanges();

    expect(host.querySelector('.info')?.textContent).toContain('Tenés');
    expect(
      host.querySelector('.catalog generic-item-tile button[aria-pressed="true"]'),
    ).not.toBeNull();
  });

  it('only adds a group for items of an unknown scope when there are some', () => {
    const badges = (): string[] =>
      Array.from(host.querySelectorAll('.group generic-badge')).map(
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
