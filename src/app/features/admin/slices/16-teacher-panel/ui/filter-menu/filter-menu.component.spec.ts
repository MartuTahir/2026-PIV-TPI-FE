import { OverlayContainer } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenericMenuItem } from '@2026-p4-fe/ui';

import { TeacherPanelFilterMenuComponent } from './filter-menu.component';

const OPTIONS: GenericMenuItem[] = [
  { id: 'ALL', label: 'Todos (32)' },
  { id: 'RED', label: '🔴 Riesgo alto (4)' },
  { id: 'YELLOW', label: '🟡 Riesgo medio (8)' },
  { id: 'GREEN', label: '🟢 Riesgo bajo (20)' },
];

describe('TeacherPanelFilterMenuComponent', () => {
  let fixture: ComponentFixture<TeacherPanelFilterMenuComponent>;
  let chosen: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelFilterMenuComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelFilterMenuComponent);
    chosen = [];
    fixture.componentInstance.chosen.subscribe(id => chosen.push(id));
    fixture.componentRef.setInput('title', 'Riesgo');
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.detectChanges();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const trigger = (): HTMLButtonElement => {
    const button = element().querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    if (!button) {
      throw new Error('The kit menu button was not rendered');
    }
    return button;
  };

  // The kit renders the open menu in a CDK overlay, outside the component.
  const menuItems = (): HTMLButtonElement[] =>
    Array.from(
      TestBed.inject(OverlayContainer)
        .getContainerElement()
        .querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );

  function openMenu(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('should be a single button that names what it filters and the choice in force', () => {
    expect(trigger().textContent).toContain('Riesgo: Todos (32)');
    expect(menuItems()).toEqual([]);
  });

  it('should use the title it is given, so the same menu can filter something else', () => {
    fixture.componentRef.setInput('title', 'Evolución');
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Evolución: Todos (32)');
  });

  it('should name the chosen item on the button', () => {
    fixture.componentRef.setInput('selected', 'RED');
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Riesgo: 🔴 Riesgo alto (4)');
  });

  it('should list every choice once the button is opened', () => {
    openMenu();

    expect(menuItems().map(item => item.textContent?.trim())).toEqual([
      '✓ Todos (32)',
      '🔴 Riesgo alto (4)',
      '🟡 Riesgo medio (8)',
      '🟢 Riesgo bajo (20)',
    ]);
  });

  it('should mark the choice in force and only that one', () => {
    fixture.componentRef.setInput('selected', 'YELLOW');
    fixture.detectChanges();

    openMenu();

    const marked = menuItems().filter(item => item.textContent?.includes('✓'));
    expect(marked.length).toBe(1);
    expect(marked[0].textContent).toContain('Riesgo medio');
  });

  it('should emit the id of the choice the user makes', () => {
    openMenu();

    menuItems()[2].click();

    expect(chosen).toEqual(['YELLOW']);
  });

  it('should emit the first id when the user picks the first item', () => {
    fixture.componentRef.setInput('selected', 'RED');
    fixture.detectChanges();
    openMenu();

    menuItems()[0].click();

    expect(chosen).toEqual(['ALL']);
  });

  it('should fall back to everyone on the button when the choice is not among the options', () => {
    fixture.componentRef.setInput('options', []);
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Riesgo: Todos');
  });

  // --- Cases the specs above do not reach ---

  it('should follow the counts when the options change', () => {
    fixture.componentRef.setInput('selected', 'RED');
    fixture.detectChanges();

    fixture.componentRef.setInput('options', [
      { id: 'ALL', label: 'Todos (5)' },
      { id: 'RED', label: 'Riesgo alto (1)' },
    ]);
    fixture.detectChanges();

    expect(trigger().textContent).toContain('Riesgo: Riesgo alto (1)');
    openMenu();
    expect(menuItems().map(item => item.textContent?.trim())).toEqual([
      'Todos (5)',
      '✓ Riesgo alto (1)',
    ]);
  });

  it('should mark nothing and name everyone when the choice is not one of the options', () => {
    fixture.componentRef.setInput('selected', 'WORSENED');
    fixture.detectChanges();

    openMenu();

    expect(trigger().textContent?.trim()).toBe('Riesgo: Todos');
    expect(menuItems().filter(item => item.textContent?.includes('✓'))).toEqual([]);
    expect(menuItems().length).toBe(4);
  });

  it('should leave the choice to its parent: picking an item does not move the mark by itself', () => {
    openMenu();

    menuItems()[1].click();
    fixture.detectChanges();

    expect(chosen).toEqual(['RED']);
    expect(trigger().textContent).toContain('Riesgo: Todos (32)');
    openMenu();
    const marked = menuItems().filter(item => item.textContent?.includes('✓'));
    expect(marked.map(item => item.textContent?.trim())).toEqual(['✓ Todos (32)']);
  });

  it('should keep the mark out of the button, which already names the choice', () => {
    fixture.componentRef.setInput('selected', 'GREEN');
    fixture.detectChanges();

    expect(trigger().textContent).not.toContain('✓');
  });
});
