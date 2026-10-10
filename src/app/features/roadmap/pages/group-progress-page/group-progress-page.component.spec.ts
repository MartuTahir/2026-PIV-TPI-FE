import type { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type {
  CohortGroup,
  CohortParticipantPageResponse,
} from '../../../courses/data-access/cohort-groups.models';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { GroupProgressDataPort } from '../../data-access/group-progress/group-progress-data.port';
import type { GroupProgress } from '../../data-access/group-progress/group-progress.models';
import { GroupProgressPageComponent } from './group-progress-page.component';

const COURSE = 'course-1';
const G_2W1: CohortGroup = { id: 'g-1', courseCohortId: COURSE, name: '2W1' };
const G_2W2: CohortGroup = { id: 'g-2', courseCohortId: COURSE, name: '2W2' };

/** Minimal stand-in for an `httpResource` already resolved, failed or still loading. */
function resource<T>(
  value: T | undefined,
  state: 'ok' | 'loading' | 'error' = 'ok',
): HttpResourceRef<T | undefined> & { reload: ReturnType<typeof vi.fn> } {
  return {
    value: signal(value),
    isLoading: signal(state === 'loading'),
    error: signal(state === 'error' ? new Error('boom') : undefined),
    hasValue: () => state === 'ok',
    reload: vi.fn(),
  } as unknown as HttpResourceRef<T | undefined> & { reload: ReturnType<typeof vi.fn> };
}

function progressOf(group: CohortGroup, students: GroupProgress['students']): GroupProgress {
  return { group: { id: group.id, name: group.name }, totalStudents: students.length, students };
}

interface Setup {
  groups?: HttpResourceRef<CohortGroup[] | undefined>;
  roster?: CohortParticipantPageResponse;
  getGroupProgress?: (courseId: string, groupId: string) => Observable<GroupProgress>;
}

function create(setup: Setup = {}): ComponentFixture<GroupProgressPageComponent> {
  TestBed.configureTestingModule({
    imports: [GroupProgressPageComponent],
    providers: [
      provideRouter([]),
      provideSpanishI18n(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ id: COURSE }) } },
      },
      {
        provide: CohortGroupsService,
        useValue: {
          listGroups: (): HttpResourceRef<CohortGroup[] | undefined> =>
            setup.groups ?? resource([G_2W1, G_2W2]),
          listStudents: (): HttpResourceRef<CohortParticipantPageResponse | undefined> =>
            resource(setup.roster ?? { content: [] }),
        },
      },
      {
        provide: GroupProgressDataPort,
        useValue: {
          getGroupProgress: setup.getGroupProgress ?? ((): Observable<GroupProgress> => of()),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(GroupProgressPageComponent);
  fixture.detectChanges();
  return fixture;
}

/** Protected members the specs need to drive. */
function internals(c: GroupProgressPageComponent): {
  groupId: WritableSignal<string>;
  retry(): void;
} {
  return c as unknown as ReturnType<typeof internals>;
}

function pick(fixture: ComponentFixture<GroupProgressPageComponent>, groupId: string): void {
  internals(fixture.componentInstance).groupId.set(groupId);
  fixture.detectChanges();
}

function text(fixture: ComponentFixture<GroupProgressPageComponent>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

describe('GroupProgressPageComponent', () => {
  it('offers the groups of the cohort and waits for the teacher to pick one', () => {
    const getGroupProgress = vi.fn();
    const fixture = create({ getGroupProgress });
    const options = [...(fixture.nativeElement as HTMLElement).querySelectorAll('option')].map(
      option => option.textContent?.trim(),
    );

    expect(options).toContain('2W1');
    expect(options).toContain('2W2');
    expect(text(fixture)).toContain('Todavía no elegiste una comisión');
    expect(getGroupProgress).not.toHaveBeenCalled();
  });

  it('shows the progress of every student of the chosen group, with the name from Courses', () => {
    const getGroupProgress = vi.fn(() =>
      of(
        progressOf(G_2W1, [
          { studentId: 'u-ana', xpTotal: 900, completedNodes: 5, totalNodes: 6 },
          { studentId: 'u-beto', xpTotal: 400, completedNodes: 1, totalNodes: 6 },
        ]),
      ),
    );
    const fixture = create({
      getGroupProgress,
      roster: {
        content: [
          { userId: 'u-ana', fullName: 'Ana Sosa' },
          { userId: 'u-beto', firstName: 'Beto', lastName: 'Ruiz' },
        ],
      },
    });

    pick(fixture, G_2W1.id);
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];

    expect(getGroupProgress).toHaveBeenCalledWith(COURSE, G_2W1.id);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Ana Sosa');
    expect(rows[0].textContent).toContain('900');
    expect(rows[0].textContent).toContain('5 de 6 nodos');
    expect(rows[1].textContent).toContain('Beto Ruiz');
    expect(rows[1].textContent).toContain('1 de 6 nodos');
    expect(text(fixture)).toContain('2 alumnos en 2W1');
  });

  it('keeps the total of each student: it may differ inside the same group', () => {
    const fixture = create({
      getGroupProgress: () =>
        of(
          progressOf(G_2W1, [
            { studentId: 'u-ana', xpTotal: 900, completedNodes: 0, totalNodes: 11 },
            { studentId: 'u-beto', xpTotal: 400, completedNodes: 0, totalNodes: 6 },
          ]),
        ),
    });

    pick(fixture, G_2W1.id);
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];

    expect(rows[0].textContent).toContain('0 de 11 nodos');
    expect(rows[1].textContent).toContain('0 de 6 nodos');
  });

  it('falls back to a short id when Courses does not bring the name of a student', () => {
    const fixture = create({
      getGroupProgress: () =>
        of(
          progressOf(G_2W1, [
            { studentId: 'abcdef12-3456', xpTotal: 100, completedNodes: 0, totalNodes: 4 },
          ]),
        ),
    });

    pick(fixture, G_2W1.id);

    expect(text(fixture)).toContain('Estudiante abcdef12');
  });

  it('says there are no nodes instead of drawing an empty bar', () => {
    const fixture = create({
      getGroupProgress: () =>
        of(
          progressOf(G_2W1, [{ studentId: 'u-ana', xpTotal: 0, completedNodes: 0, totalNodes: 0 }]),
        ),
    });

    pick(fixture, G_2W1.id);

    expect(text(fixture)).toContain('Sin nodos disponibles');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-progress')).toBeNull();
  });

  it('asks again when the teacher changes the group', () => {
    const getGroupProgress = vi.fn((_course: string, groupId: string) =>
      of(
        progressOf(groupId === G_2W1.id ? G_2W1 : G_2W2, [
          { studentId: `u-${groupId}`, xpTotal: 1, completedNodes: 0, totalNodes: 1 },
        ]),
      ),
    );
    const fixture = create({ getGroupProgress });

    pick(fixture, G_2W1.id);
    pick(fixture, G_2W2.id);

    expect(getGroupProgress).toHaveBeenLastCalledWith(COURSE, G_2W2.id);
    expect(text(fixture)).toContain('1 alumnos en 2W2');
  });

  it('shows the empty state of a group without students', () => {
    const fixture = create({ getGroupProgress: () => of(progressOf(G_2W1, [])) });

    pick(fixture, G_2W1.id);

    expect(text(fixture)).toContain('Esta comisión no tiene alumnos');
    expect((fixture.nativeElement as HTMLElement).querySelector('table')).toBeNull();
  });

  it('shows the error state when the progress fails and retries on demand', () => {
    const getGroupProgress = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('boom')))
      .mockReturnValue(
        of(
          progressOf(G_2W1, [
            { studentId: 'u-ana', xpTotal: 900, completedNodes: 5, totalNodes: 6 },
          ]),
        ),
      );
    const fixture = create({ getGroupProgress });

    pick(fixture, G_2W1.id);
    expect(text(fixture)).toContain('No pudimos traer el avance de la comisión');

    internals(fixture.componentInstance).retry();
    fixture.detectChanges();

    expect(getGroupProgress).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('5 de 6 nodos');
  });

  it('says the course has no groups when Courses answers an empty list', () => {
    const fixture = create({ groups: resource<CohortGroup[]>([]) });

    expect(text(fixture)).toContain('Este curso no tiene comisiones');
    expect((fixture.nativeElement as HTMLElement).querySelector('select')).toBeNull();
  });

  it('shows the error state when the groups cannot be loaded and reloads them on demand', () => {
    const groups = resource<CohortGroup[]>(undefined, 'error');
    const fixture = create({ groups });
    const el = fixture.nativeElement as HTMLElement;

    expect(text(fixture)).toContain('No pudimos traer las comisiones');
    el.querySelector<HTMLElement>('generic-button')?.click();

    expect(groups.reload).toHaveBeenCalled();
  });

  it('reminds that the ranking belongs to the whole cohort and links to it', () => {
    const fixture = create();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.note-link',
    );

    expect(text(fixture)).toContain('El ranking es de toda la cohorte');
    expect(link?.getAttribute('href')).toBe(`/ranking/${COURSE}`);
  });
});
