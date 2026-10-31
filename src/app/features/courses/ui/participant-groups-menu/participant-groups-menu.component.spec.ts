import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { ParticipantGroupsMenuComponent } from './participant-groups-menu.component';

describe('ParticipantGroupsMenuComponent', () => {
  let fixture: ComponentFixture<ParticipantGroupsMenuComponent>;
  let component: ParticipantGroupsMenuComponent;
  let host: HTMLElement;

  const mockGroups: CohortGroup[] = [
    { id: 'g-1', name: 'Comisión A', courseCohortId: 'c-1' },
    { id: 'g-2', name: 'Comisión B', courseCohortId: 'c-1' },
    { id: 'g-3', name: 'Comisión C', courseCohortId: 'c-1' },
  ];

  function render(
    groups: readonly CohortGroup[],
    memberOf: readonly CohortGroup[],
    menuStyle: Record<string, string> = {},
  ): void {
    fixture.componentRef.setInput('groups', groups);
    fixture.componentRef.setInput('memberOf', memberOf);
    fixture.componentRef.setInput('menuStyle', menuStyle);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParticipantGroupsMenuComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ParticipantGroupsMenuComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders empty hint when no groups exist in the cohort', () => {
    render([], []);

    const emptyHint = host.querySelector('.menu-empty-hint');
    expect(emptyHint).not.toBeNull();
    expect(emptyHint?.textContent?.trim()).toBeTruthy();

    const items = host.querySelectorAll('[role="menuitemcheckbox"]');
    expect(items.length).toBe(0);
  });

  it('renders all groups with correct aria-checked attributes and indicators', () => {
    render(mockGroups, [mockGroups[1]]); // Student is member of Comisión B only

    const items = host.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]');
    expect(items.length).toBe(3);

    // Group 1: not a member
    expect(items[0].getAttribute('aria-checked')).toBe('false');
    expect(
      items[0].querySelector('.custom-checkbox-indicator')?.classList.contains('checked'),
    ).toBe(false);
    expect(items[0].textContent).toContain('Comisión A');

    // Group 2: member
    expect(items[1].getAttribute('aria-checked')).toBe('true');
    expect(
      items[1].querySelector('.custom-checkbox-indicator')?.classList.contains('checked'),
    ).toBe(true);
    expect(items[1].textContent).toContain('Comisión B');
    expect(items[1].textContent).toContain('✓');

    // Group 3: not a member
    expect(items[2].getAttribute('aria-checked')).toBe('false');
    expect(
      items[2].querySelector('.custom-checkbox-indicator')?.classList.contains('checked'),
    ).toBe(false);
  });

  it('emits groupToggle when an option is clicked', () => {
    render(mockGroups, [mockGroups[0]]);

    let toggled: CohortGroup | undefined;
    component.groupToggle.subscribe(g => (toggled = g));

    const items = host.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]');
    items[1].click();

    expect(toggled).toEqual(mockGroups[1]);
  });

  it('matches membership by name if legacy row contains name instead of id', () => {
    const legacyMember: CohortGroup = {
      id: 'Comisión C',
      name: 'Comisión C',
      courseCohortId: 'c-1',
    };
    render(mockGroups, [legacyMember]);

    const items = host.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]');
    expect(items[2].getAttribute('aria-checked')).toBe('true');
  });

  it('applies custom menuStyle to root element', () => {
    render(mockGroups, [], { top: '150px', left: '200px' });

    const menu = host.querySelector<HTMLElement>('.multi-group-menu');
    expect(menu?.style.top).toBe('150px');
    expect(menu?.style.left).toBe('200px');
  });
});
