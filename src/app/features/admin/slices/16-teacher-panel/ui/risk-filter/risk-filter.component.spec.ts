import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenericMenuItem } from '@2026-p4-fe/ui';

import { RiskFilter } from '../../data-access/teacher-panel.models';
import { TeacherPanelRiskFilterComponent } from './risk-filter.component';

const OPTIONS: GenericMenuItem[] = [
  { id: 'ALL', label: 'Todos (32)' },
  { id: 'RED', label: '🔴 Riesgo alto (4)' },
  { id: 'YELLOW', label: '🟡 Riesgo medio (8)' },
  { id: 'GREEN', label: '🟢 Riesgo bajo (20)' },
];

describe('TeacherPanelRiskFilterComponent', () => {
  let fixture: ComponentFixture<TeacherPanelRiskFilterComponent>;
  let chosen: RiskFilter[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelRiskFilterComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelRiskFilterComponent);
    chosen = [];
    fixture.componentInstance.filterChange.subscribe(filter => chosen.push(filter));
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.detectChanges();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const trigger = (): HTMLButtonElement => {
    const button = element().querySelector<HTMLButtonElement>('button.trigger');
    if (!button) {
      throw new Error('The kit menu button was not rendered');
    }
    return button;
  };

  const menuItems = (): HTMLButtonElement[] =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));

  function openMenu(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('should be a single button that names the filter in force', () => {
    expect(trigger().textContent).toContain('Filtrar: Todos (32)');
    expect(menuItems()).toEqual([]);
  });

  it('should name the chosen level on the button', () => {
    fixture.componentRef.setInput('selected', 'RED');
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Filtrar: 🔴 Riesgo alto (4)');
  });

  it('should list every filter once the button is opened', () => {
    openMenu();

    expect(menuItems().map(item => item.textContent?.trim())).toEqual([
      '✓ Todos (32)',
      '🔴 Riesgo alto (4)',
      '🟡 Riesgo medio (8)',
      '🟢 Riesgo bajo (20)',
    ]);
  });

  it('should mark the filter in force and only that one', () => {
    fixture.componentRef.setInput('selected', 'YELLOW');
    fixture.detectChanges();

    openMenu();

    const marked = menuItems().filter(item => item.textContent?.includes('✓'));
    expect(marked.length).toBe(1);
    expect(marked[0].textContent).toContain('Riesgo medio');
  });

  it('should emit the level the user picks', () => {
    openMenu();

    menuItems()[2].click();

    expect(chosen).toEqual(['YELLOW']);
  });

  it('should emit everyone when the user picks the first item', () => {
    fixture.componentRef.setInput('selected', 'RED');
    fixture.detectChanges();
    openMenu();

    menuItems()[0].click();

    expect(chosen).toEqual(['ALL']);
  });

  it('should read an item it does not know as everyone', () => {
    fixture.componentInstance.onSelect({ id: 'PURPLE', label: 'Violeta' });

    expect(chosen).toEqual(['ALL']);
  });

  it('should fall back to everyone on the button when the filter is not among the options', () => {
    fixture.componentRef.setInput('options', []);
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Filtrar: Todos');
  });
});
