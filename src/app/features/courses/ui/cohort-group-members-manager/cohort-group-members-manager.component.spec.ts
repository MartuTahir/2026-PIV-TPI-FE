import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { CohortGroupMembersManagerComponent } from './cohort-group-members-manager.component';

describe('CohortGroupMembersManagerComponent', () => {
  let fixture: ComponentFixture<CohortGroupMembersManagerComponent>;
  let component: CohortGroupMembersManagerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGroupMembersManagerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGroupMembersManagerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('group', {
      id: 'group-1',
      courseCohortId: 'cohort-1',
      name: 'Grupo 1',
    });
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
});
