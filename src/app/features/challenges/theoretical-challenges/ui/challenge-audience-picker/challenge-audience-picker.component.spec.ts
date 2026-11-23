import { Component, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { CohortGroupsService } from '../../../../courses/data-access/cohort-groups.service';
import { CohortParticipant } from '../../../../courses/data-access/cohort-groups.models';
import { ChallengeAudienceSelection } from '../../data-access/challenge-audience.models';

import { ChallengeAudiencePickerComponent } from './challenge-audience-picker.component';

/** A resource-shaped stub: the picker reads `value()` and `error()` only. */
const resource = <T>(
  value: T | undefined,
  error: unknown = null,
): { value: WritableSignal<T | undefined>; error: WritableSignal<unknown> } => ({
  value: signal(value),
  error: signal(error),
});

const GROUPS = [
  { id: 'g-1', courseCohortId: 'cohort', name: 'Comisión A' },
  { id: 'g-2', courseCohortId: 'cohort', name: 'Comisión B' },
];

/** Enrollment id (`id`) and user id (`userId`) differ: the audience must carry the user id. */
const PARTICIPANTS: CohortParticipant[] = [
  { id: 'e-1', userId: 'u-1', firstName: 'María', lastName: 'Gómez', role: 'STUDENT', groups: [] },
  { id: 'e-2', userId: 'u-2', firstName: 'Juan', lastName: 'Pérez', role: 'STUDENT', groups: [] },
  { id: 'e-3', userId: 'u-3', firstName: 'Ana', lastName: 'Ruiz', role: 'PROFESSOR', groups: [] },
];

@Component({
  imports: [ChallengeAudiencePickerComponent],
  template: `
    <app-challenge-audience-picker
      [courseCohortId]="cohort"
      [initial]="initial"
      (changed)="last = $event"
      (validChanged)="valid = $event"
    />
  `,
})
class HostComponent {
  cohort = 'cohort';
  initial: ChallengeAudienceSelection = { mode: 'ALL', groups: [], students: [] };
  last: ChallengeAudienceSelection | null = null;
  valid: boolean | null = null;
}

/** Picks as the page starts them: with nobody picked the audience is "all students". */
interface Picks {
  groups: string[];
  students: string[];
}

const withMode = (picks: Picks): ChallengeAudienceSelection => ({
  mode: picks.groups.length > 0 || picks.students.length > 0 ? 'RESTRICTED' : 'ALL',
  ...picks,
});

describe('ChallengeAudiencePickerComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let groupsError: unknown;
  let rosterError: unknown;
  let rosterLoading: boolean;

  const stubs = {
    listGroups: vi.fn((_cohortId: () => string | undefined, _options?: unknown) =>
      resource(GROUPS, groupsError),
    ),
    listAllStudents: vi.fn((_cohortId: () => string | undefined, _options?: unknown) => ({
      students: signal(PARTICIPANTS),
      loading: signal(rosterLoading),
      error: signal(rosterError),
    })),
  };

  const create = (initial?: Picks): void => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideSpanishI18n(), { provide: CohortGroupsService, useValue: stubs }],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    if (initial) host.initial = withMode(initial);
    fixture.detectChanges();
  };

  const picker = (): HTMLElement =>
    (fixture.nativeElement as HTMLElement).querySelector('app-challenge-audience-picker')!;

  beforeEach(() => {
    groupsError = null;
    rosterError = null;
    rosterLoading = false;
    vi.clearAllMocks();
  });

  it('lists the groups and the students of the cohort it receives', () => {
    create();
    const [groupsCohort, groupsOptions] = stubs.listGroups.mock.calls[0];
    const [rosterCohort, rosterOptions] = stubs.listAllStudents.mock.calls[0];
    expect(groupsCohort()).toBe('cohort');
    expect(rosterCohort()).toBe('cohort');
    expect(groupsOptions).toEqual({ quiet: true });
    expect(rosterOptions).toEqual({ quiet: true });
  });

  it('offers no groups link without a cohort', () => {
    create();
    host.cohort = '';
    fixture.detectChanges();
    fixture.detectChanges();
    expect(picker().querySelector('a.manage-groups')).toBeNull();
  });

  it('links the groups of the cohort in a new tab under "some"', () => {
    create();
    expect(picker().querySelector('a.manage-groups')).toBeNull();
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    fixture.detectChanges();
    const link = picker().querySelector('a.manage-groups');
    expect(link?.textContent?.trim()).toBe('Crear o editar grupos del curso');
    expect(link?.getAttribute('href')).toBe('/courses/cohort/groups');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener');
  });

  it('opens in "all students" when nothing was picked, and emits nothing until changed', () => {
    create();
    expect(picker().querySelector('.list')).toBeNull();
    expect(host.last).toBeNull();
  });

  it('opens in "some" with the picks of the audience it starts from', () => {
    create({ groups: ['g-1'], students: ['u-2'] });
    expect(picker().querySelector('.chosen')).not.toBeNull();
    expect(picker().textContent).toContain('Comisión A');
    expect(picker().textContent).toContain('Pérez, Juan');
  });

  it('names a saved student who is no longer in the cohort, and can remove them', () => {
    create({ groups: [], students: ['u-gone'] });
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    expect(picker().textContent).toContain('Alumno (ya no está en la cohorte)');
    pickerInstance.toggleStudent('u-gone', false);
    fixture.detectChanges();
    // Removing the last pick keeps "some": the page then refuses to save it, instead of going to "all".
    expect(host.last).toEqual({ mode: 'RESTRICTED', groups: [], students: [] });
  });

  it('does not say a saved student left the cohort while the roster is still loading', () => {
    rosterLoading = true;
    create({ groups: [], students: ['u-gone'] });
    expect(picker().textContent).toContain('Cargando alumno…');
    expect(picker().textContent).not.toContain('ya no está en la cohorte');
  });

  it('does not say a saved student left the cohort when the roster read failed', () => {
    rosterError = new Error('down');
    create({ groups: [], students: ['u-gone'] });
    expect(picker().textContent).toContain('No pudimos identificar al alumno');
    expect(picker().textContent).not.toContain('ya no está en la cohorte');
  });

  it('names a saved group that is no longer in the cohort with a fallback text', () => {
    create({ groups: ['g-gone'], students: [] });
    expect(picker().textContent).toContain('Grupo (ya no existe)');
  });

  it('gives each remove button the name of what it removes', () => {
    create({ groups: ['g-1'], students: ['u-2'] });
    const labels = [...picker().querySelectorAll('.chip button')].map(button =>
      button.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'Quitar a Comisión A de la audiencia',
      'Quitar a Pérez, Juan de la audiencia',
    ]);
  });

  it('emits the user id, not the enrollment id, of a picked student', () => {
    create();
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    pickerInstance.toggleStudent('u-1', true);
    fixture.detectChanges();
    expect(host.last).toEqual({ mode: 'RESTRICTED', groups: [], students: ['u-1'] });
  });

  it('emits the group picked when restricted', () => {
    create();
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    pickerInstance.toggleGroup('g-2', true);
    fixture.detectChanges();
    expect(host.last).toEqual({ mode: 'RESTRICTED', groups: ['g-2'], students: [] });
  });

  it('emits an empty selection when switched back to all students', () => {
    create({ groups: ['g-1'], students: [] });
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('ALL');
    fixture.detectChanges();
    expect(host.last).toEqual({ mode: 'ALL', groups: [], students: [] });
  });

  it('keeps only students of role STUDENT and matches the search without accents', () => {
    create({ groups: [], students: [] });
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    pickerInstance.setTab('students');
    fixture.detectChanges();
    expect(pickerInstance.matchingStudents().map(student => student.label)).toEqual(
      ['Gómez, María', 'Pérez, Juan'].map(label => label),
    );
    pickerInstance.search.set('perez');
    expect(pickerInstance.matchingStudents().map(student => student.id)).toEqual(['u-2']);
  });

  it('flags a failed read of the groups or the roster for the callout', () => {
    groupsError = new Error('down');
    create({ groups: [], students: [] });
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    expect(pickerInstance.loadFailed()).toBe(true);
  });

  it('warns and flags as not savable when "some" has nobody picked', () => {
    create();
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    fixture.detectChanges();
    expect(picker().textContent).toContain('Elegí al menos un grupo o alumno');
    expect(host.valid).toBe(false);
  });

  it('stops warning and is savable again once a group or student is picked', () => {
    create();
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('RESTRICTED');
    pickerInstance.toggleGroup('g-1', true);
    fixture.detectChanges();
    expect(picker().textContent).not.toContain('Elegí al menos un grupo o alumno');
    expect(host.valid).toBe(true);
  });

  it('is savable as "all students" without picks, and again once picks are removed', () => {
    create({ groups: ['g-1'], students: [] });
    const pickerInstance = fixture.debugElement.children[0]
      .componentInstance as ChallengeAudiencePickerComponent;
    pickerInstance.setMode('ALL');
    fixture.detectChanges();
    expect(host.valid).toBe(true);
    expect(picker().textContent).not.toContain('Elegí al menos un grupo o alumno');

    pickerInstance.setMode('RESTRICTED');
    pickerInstance.toggleGroup('g-1', false);
    fixture.detectChanges();
    expect(host.valid).toBe(false);
  });
});
