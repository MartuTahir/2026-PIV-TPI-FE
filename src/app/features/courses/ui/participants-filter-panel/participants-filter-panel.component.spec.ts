import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ParticipantsFilterPanelComponent } from './participants-filter-panel.component';

describe('ParticipantsFilterPanelComponent', () => {
  let fixture: ComponentFixture<ParticipantsFilterPanelComponent>;
  let component: ParticipantsFilterPanelComponent;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParticipantsFilterPanelComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ParticipantsFilterPanelComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('groups', [
      { id: 'g1', name: 'Grupo Alpha', courseCohortId: 'c1' },
    ]);
    fixture.detectChanges();
  });

  function clickItem(text: string): void {
    const item = [...host.querySelectorAll<HTMLButtonElement>('.submenu-item')].find(button =>
      button.textContent?.includes(text),
    );
    item?.click();
  }

  it('opens one accordion section at a time, starting with the role one', () => {
    expect(component.expandedSection()).toBe('role');

    component.toggleSection('group');
    expect(component.expandedSection()).toBe('group');

    component.toggleSection('group');
    expect(component.expandedSection()).toBeNull();
  });

  it('emits the picked role and marks the selected one', () => {
    let picked = '';
    component.roleChange.subscribe(role => (picked = role));
    fixture.componentRef.setInput('role', 'STUDENT');
    fixture.detectChanges();

    expect(host.querySelector('.submenu-item.active')?.textContent).toContain('Estudiantes');
    expect(host.querySelector('.selected-pill')).not.toBeNull();

    clickItem('Profesores Titulares');
    expect(picked).toBe('PROFESSOR');
  });

  it('lists the cohort groups and emits the group name', () => {
    let picked = '';
    component.groupChange.subscribe(group => (picked = group));
    component.toggleSection('group');
    fixture.detectChanges();

    clickItem('Grupo Alpha');
    expect(picked).toBe('Grupo Alpha');
  });

  it('offers to clear only while a filter is active', () => {
    expect(host.querySelector('.clear-filters-btn')).toBeNull();

    let cleared = false;
    component.cleared.subscribe(() => (cleared = true));
    fixture.componentRef.setInput('hasActiveFilters', true);
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.clear-filters-btn')?.click();

    expect(cleared).toBe(true);
  });
});
