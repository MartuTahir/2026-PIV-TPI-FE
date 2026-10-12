import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericInput } from '@2026-p4-fe/ui';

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
    Array.from(host.querySelectorAll(`${selector} .tile`)).map(
      tile => tile.getAttribute('aria-label') ?? '',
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
      items: Array.from(group.querySelectorAll('.tile')).map(t => t.getAttribute('aria-label')),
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
    expect(host.querySelector('.remove-btn')).toBeNull();
    expect(text()).toContain('todavía no está disponible');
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
      unlockedItems: [{ id: 'x', name: 'Misterio', icon: 'scroll', scope: 'OTHER', quantity: 1 }],
    });

    expect(badges()).toContain('Otro alcance');
  });

  it('warns that equipped items of a scope Accounting does not apply yet are never used', () => {
    show({
      ...course,
      equippedItems: [
        { id: 'n', name: 'Nota', icon: 'scroll', scope: 'NO_EXAMS', quantity: 1 },
        { id: 'a', name: 'Pergamino', icon: 'scroll', scope: 'ALL', quantity: 1 },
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
