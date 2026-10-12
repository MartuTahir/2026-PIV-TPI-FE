import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { CohortGroupMembersManagerComponent } from './cohort-group-members-manager.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('CohortGroupMembersManagerComponent', () => {
  let fixture: ComponentFixture<CohortGroupMembersManagerComponent>;
  let component: CohortGroupMembersManagerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortGroupMembersManagerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGroupMembersManagerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('group', {
      id: 'group-1',
      courseCohortId: 'cohort-1',
      name: 'Grupo 1',
    });
    fixture.componentRef.setInput('availableGroups', [
      {
        id: 'group-1',
        courseCohortId: 'cohort-1',
        name: 'Grupo 1',
      },
      {
        id: 'group-2',
        courseCohortId: 'cohort-1',
        name: 'Grupo 2',
      },
    ]);
    fixture.componentRef.setInput('participants', [
      {
        id: 'member-1',
        fullName: 'Ada Miembro',
        email: 'ada@example.com',
        status: 'VALIDATED',
        groups: [{ id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo 1' }],
      },
      {
        id: 'candidate-1',
        fullName: 'Grace Disponible',
        email: 'grace@example.com',
        status: 'VALIDATED',
        groups: [],
      },
      {
        id: 'pending-1',
        fullName: 'Linus Pendiente',
        email: 'linus@example.com',
        status: 'PENDING',
        groups: [],
      },
    ]);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
  });

  describe('pagination', () => {
    const compiled = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const press = (label: string): void => {
      compiled().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
      fixture.detectChanges();
    };

    beforeEach(() => {
      fixture.componentRef.setInput('totalPages', 3);
      fixture.componentRef.setInput('totalElements', 250);
      fixture.componentRef.setInput('pageSize', 100);
      fixture.detectChanges();
    });

    it('shows the shared pagination only when there is more than one page', () => {
      expect(compiled().querySelector('generic-pagination')).not.toBeNull();

      fixture.componentRef.setInput('totalPages', 1);
      fixture.detectChanges();

      expect(compiled().querySelector('generic-pagination')).toBeNull();
    });

    it('emits the zero-based page the user picks', () => {
      const picked: number[] = [];
      component.pageChange.subscribe(index => picked.push(index));

      press('Página siguiente');

      expect(picked).toEqual([1]);
    });

    it('disables the pager while a membership change is in flight', () => {
      const next = (): HTMLButtonElement =>
        compiled().querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!;
      // A button inside a disabled fieldset is disabled through :disabled, not its own property.
      expect(next().matches(':disabled')).toBe(false);

      fixture.componentRef.setInput('busy', true);
      fixture.detectChanges();

      expect(next().matches(':disabled')).toBe(true);
    });
  });

  it('separates current members from available students', () => {
    expect(component.memberOptions().map(option => option.value)).toEqual(['member-1']);
    expect(component.candidateOptions().map(option => option.value)).toEqual([
      'candidate-1',
      'pending-1',
    ]);
    expect(component.candidateOptions()[1].disabled).toBe(true);
  });

  it('shows nested participant details without exposing the technical enrollment status', () => {
    fixture.componentRef.setInput('participants', [
      {
        id: 'candidate-2',
        user: { firstNames: 'Cora', lastNames: 'River', email: 'cora@example.com' },
        status: 'VALIDATED',
        groups: [],
      },
    ]);
    fixture.detectChanges();

    expect(component.candidateOptions()).toEqual([
      {
        value: 'candidate-2',
        label: 'Cora River',
        description: 'cora@example.com',
        disabled: false,
      },
    ]);
  });

  it('keeps multiple selected candidates', () => {
    component.toggleCandidate('candidate-1', true);
    component.toggleCandidate('pending-1', true);

    expect(component.selectedCandidateIds()).toEqual(new Set(['candidate-1', 'pending-1']));
  });

  it('emits all selected enrollment ids for add and remove actions', () => {
    const added = vi.fn<(participantIds: readonly string[]) => void>();
    const removed = vi.fn<(participantIds: readonly string[]) => void>();
    component.addParticipants.subscribe(added);
    component.removeParticipants.subscribe(removed);

    component.selectedCandidateIds.set(new Set(['candidate-1', 'pending-1']));
    component.addSelected();
    component.selectedMemberIds.set(new Set(['member-1']));
    component.removeSelected();

    expect(added).toHaveBeenCalledTimes(1);
    expect(added).toHaveBeenCalledWith(['candidate-1', 'pending-1']);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledWith(['member-1']);
  });

  it('emits selected enrollment ids and target group when moving members', () => {
    const moved =
      vi.fn<(request: { participantIds: readonly string[]; cohortGroupId: string }) => void>();
    component.moveParticipants.subscribe(moved);

    component.selectedMemberIds.set(new Set(['member-1']));
    component.selectedMoveGroupId.set('group-2');
    component.moveSelected();

    expect(component.movableGroupOptions()).toEqual([{ value: 'group-2', label: 'Grupo 2' }]);
    expect(moved).toHaveBeenCalledTimes(1);
    expect(moved).toHaveBeenCalledWith({
      participantIds: ['member-1'],
      cohortGroupId: 'group-2',
    });
  });
});
