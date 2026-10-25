import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import {
  CourseAiBudget,
  CourseAiDomains,
  CourseAiSummary,
  CourseStudentBudgets,
} from '../../data-access/course-ai-consumption.models';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import type { CourseAiRoster } from '../../data-access/course-ai-consumption.models';
import { CohortAiConsumptionPageComponent } from './cohort-ai-consumption-page.component';

describe('CohortAiConsumptionPageComponent', () => {
  let fixture: ComponentFixture<CohortAiConsumptionPageComponent>;
  let page: CohortAiConsumptionPageComponent;
  const cohort = signal({ id: 'c1', aiEnabled: true });
  const canWrite = signal(true);
  const isStudent = signal(false);
  const period = { from: '2026-10-01', to: '2026-10-22' };
  const usage = { calls: 2, tokensIn: 20, tokensOut: 10, costUsd: '0.0001' };
  const summary = fakeResource<CourseAiSummary | undefined>(undefined);
  const domains = fakeResource<CourseAiDomains | undefined>(undefined);
  const budget = fakeResource<CourseAiBudget | undefined>(undefined);
  const assignments = fakeResource<CourseStudentBudgets | undefined>(undefined);
  const roster = fakeResource<CourseAiRoster | undefined>(undefined);
  const resources = [summary, domains, budget, assignments, roster];
  const service = {
    summaryResource: vi.fn(() => summary),
    domainsResource: vi.fn(() => domains),
    budgetResource: vi.fn(() => budget),
    studentsResource: vi.fn(() => assignments),
    studentsRosterResource: vi.fn(() => roster),
    topUpAll: vi.fn(),
    assign: vi.fn(),
    assignBulk: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    cohort.set({ id: 'c1', aiEnabled: true });
    canWrite.set(true);
    isStudent.set(false);
    for (const resource of resources) {
      resource.error.set(undefined);
      resource.isLoading.set(false);
    }
    summary.value.set({
      courseCohortId: 'c1',
      period,
      estimated: true,
      includeNonAi: false,
      ...usage,
      providers: [{ provider: 'openai', ...usage }],
    });
    domains.value.set({ period, estimated: true, includeNonAi: false, items: [] });
    budget.value.set({
      courseCohortId: 'c1',
      totalUsd: '20.0000',
      allocatedUsd: '5.0000',
      availableUsd: '15.0000',
      consumedUsd: '1.0000',
      version: 1,
      enforcement: 'INFORMATIVE',
    });
    assignments.value.set({
      courseCohortId: 'c1',
      includeNonAi: false,
      items: [
        {
          studentId: 's1',
          allocatedUsd: '5.0000',
          consumedUsd: '1.0000',
          remainingUsd: '4.0000',
          minimumUsd: '1.0000',
        },
      ],
    });
    roster.value.set({
      complete: true,
      pendingPages: 0,
      failedPages: [],
      expectedCount: 3,
      students: [
        {
          id: 'membership-1',
          userId: 's1',
          fullName: 'Ana Pérez',
          email: '',
          role: 'STUDENT',
          status: 'ACTIVE',
        },
        {
          id: 'membership-2',
          userId: 's2',
          firstName: 'Bruno',
          lastName: 'Díaz',
          email: '',
          role: 'STUDENT',
          status: 'ACTIVE',
        },
        {
          id: 'membership-3',
          userId: 's3',
          fullName: 'Carla',
          email: '',
          role: 'STUDENT',
          status: 'INACTIVE',
        },
      ],
    });
    service.assign.mockReturnValue(of({}));
    service.assignBulk.mockReturnValue(of({}));
    service.topUpAll.mockReturnValue(
      of([
        { studentId: 's1', success: true },
        { studentId: 's2', success: true },
      ]),
    );
    await TestBed.configureTestingModule({
      imports: [CohortAiConsumptionPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortContextFacade, useValue: { cohort, canWrite, isStudent } },
        { provide: CourseAiConsumptionService, useValue: service },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortAiConsumptionPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  function text(): string {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
  function edit(amount = '10'): void {
    page.edit('single', 's1');
    page.amount.set(amount);
    page.review();
  }

  it('renders the period first, providers as secondary detail, the cumulative budget and student rows', () => {
    expect(text()).toContain('Inteligencia artificial');
    expect(text()).toContain('Consumo del período');
    expect(text()).toContain('Período aplicado: del');
    expect(text()).toContain('Presupuesto del curso (acumulado)');
    expect(text()).toContain('Presupuesto total');
    expect(text()).toContain('Ana Pérez');
    expect(text()).toContain('Bruno Díaz');
    const host = fixture.nativeElement as HTMLElement;
    // Provider identifiers are technical detail: they stay behind a disclosure.
    const providers = host.querySelector('generic-disclosure');
    expect(providers?.textContent).toContain('openai');
    const tabs = [...host.querySelectorAll<HTMLAnchorElement>('app-course-ai-section-nav a')];
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Consumo', 'Créditos']);
    expect(tabs[0].getAttribute('aria-current')).toBe('page');
    expect(host.querySelector('app-course-ai-activity')).not.toBeNull();
    const helps = [
      ...host.querySelectorAll('section[aria-labelledby="overview"] app-help-hint button'),
    ].map(button => button.getAttribute('aria-label'));
    expect(helps).toEqual(['Ayuda: Consumido estimado', 'Ayuda: Disponible para asignar']);
    expect(host.querySelector('generic-view-toggle')).toBeNull();
    expect(host.querySelector('generic-checkbox')).toBeNull();
  });

  it('hides the screen and pauses queries when AI is disabled or the context is a student', () => {
    cohort.set({ id: 'c1', aiEnabled: false });
    fixture.detectChanges();
    expect(page.query()).toBeUndefined();
    expect(text().trim()).toBe('');
    cohort.set({ id: 'c1', aiEnabled: true });
    isStudent.set(true);
    fixture.detectChanges();
    expect(page.query()).toBeUndefined();
    expect(page.cohortId()).toBeUndefined();
  });

  it('keeps unknown amounts distinct from zero and explains an inactive row', () => {
    expect(text()).toContain('Sin asignación');
    expect(text()).toContain('No informado');
    expect(text()).toContain('Alumno inactivo');
    expect(page.allRows().find(row => row.id === 's2')?.consumed).toBeNull();
    page.edit('single', 's3');
    expect(page.editing()).toBeNull();
  });

  it('searches all loaded students by name, ignoring accents', () => {
    page.search.set('BRUNO DIAZ');
    expect(page.filtered().map(row => row.id)).toEqual(['s2']);
    expect(text()).toContain('Bruno Díaz');
    expect(text()).not.toContain('Ana Pérez');
    page.search.set('no such student');
    expect(text()).toContain('No se encontraron alumnos');
  });

  it('sorts amounts highest first and then lowest with accessible state', () => {
    assignments.value.update(
      value =>
        value && {
          ...value,
          items: [
            ...value.items,
            {
              studentId: 's2',
              allocatedUsd: '12.0000',
              consumedUsd: '2.0000',
              remainingUsd: '10.0000',
              minimumUsd: '2.0000',
            },
          ],
        },
    );
    page.onSort({ key: 'allocatedRank', direction: 'asc' });
    fixture.detectChanges();
    expect(page.filtered()[0].id).toBe('s2');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('th[aria-sort]')
        ?.getAttribute('aria-sort'),
    ).toBe('descending');
    page.onSort({ key: 'allocatedRank', direction: 'desc' });
    fixture.detectChanges();
    expect(page.filtered()[0].id).toBe('s1');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('th[aria-sort]')
        ?.getAttribute('aria-sort'),
    ).toBe('ascending');
    expect(page.filtered().at(-1)?.id).toBe('s3');
  });

  it('moves focus to the student heading after a page change', async () => {
    page.changePage(1);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('students');
  });

  it('shows read-only data without mutation actions', () => {
    canWrite.set(false);
    fixture.detectChanges();
    expect(text()).toContain('Tenés permiso de consulta');
    expect(text()).not.toContain('Fijar monto a todos');
    expect(text()).not.toContain('Cambiar asignación');
    page.edit('single', 's1');
    page.save();
    expect(service.assign).not.toHaveBeenCalled();
  });

  it('renders the empty roster and no-consumption state honestly', () => {
    roster.value.update(value => value && { ...value, students: [], expectedCount: 0 });
    assignments.value.update(value => value && { ...value, items: [] });
    summary.value.update(value => value && { ...value, providers: [] });
    expect(text()).toContain('No se encontraron alumnos');
    expect(text()).toContain('No hay consumo registrado');
  });

  it('marks loading regions busy and uses ten row skeletons', () => {
    roster.isLoading.set(true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(
      host.querySelectorAll('section[aria-labelledby="students"] generic-skeleton').length,
    ).toBe(10);
    expect(
      host.querySelector('section[aria-labelledby="students"]')?.getAttribute('aria-busy'),
    ).toBe('true');
  });

  it.each([403, 503])(
    'uses the shared error state for HTTP %s while preserving other sections',
    status => {
      roster.error.set(new HttpErrorResponse({ status }));
      expect(text()).toContain(
        status === 403 ? 'No tenés permiso' : 'no está disponible temporalmente',
      );
      expect(text()).toContain('Presupuesto total');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-error-state'),
      ).not.toBeNull();
      page.retryStudents();
      expect(roster.reload).toHaveBeenCalledOnce();
      expect(assignments.reload).toHaveBeenCalledOnce();
    },
  );

  it('rejects invalid dates without changing the applied range', () => {
    const original = page.range();
    page.from.set('2026-10-22');
    page.to.set('2026-10-01');
    page.applyRange();
    expect(page.range()).toEqual(original);
    expect(page.rangeError()).toBe(true);
    page.from.set('2026-10-01');
    page.to.set('2026-10-22');
    page.applyRange();
    expect(page.query()).toMatchObject({ cohortId: 'c1', from: '2026-10-01', to: '2026-10-22' });
  });

  it.each(['-1', '1e3', '1.00001', ''])(
    'marks an invalid amount %s and focuses the input',
    async amount => {
      edit(amount);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(page.confirm()).toBe(false);
      expect(page.amountError()).toBeTruthy();
      const input = (fixture.nativeElement as HTMLElement).querySelector('.amount-field input');
      expect(input?.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(input);
      expect(service.assign).not.toHaveBeenCalled();
    },
  );

  it('validates the exact minimum, including fractions beyond four decimals', () => {
    assignments.value.update(
      value => value && { ...value, items: [{ ...value.items[0], minimumUsd: '1.00000001' }] },
    );
    edit('1.0000');
    expect(page.confirm()).toBe(false);
    expect(page.amountError()).toContain('consumió');
    page.amount.set('1.0001');
    page.review();
    expect(page.confirm()).toBe(true);
  });

  it('requires confirmation and sends an absolute single assignment to the current cohort', () => {
    edit('10,125');
    expect(page.confirm()).toBe(true);
    expect(service.assign).not.toHaveBeenCalled();
    page.save();
    expect(service.assign).toHaveBeenCalledWith(
      'c1',
      's1',
      '10.1250',
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(page.editing()).toBeNull();
    expect(page.saved()).toContain('1');
    expect(budget.reload).toHaveBeenCalledOnce();
    expect(assignments.reload).toHaveBeenCalledOnce();
  });

  it('sets one amount for all active students regardless of the search filter', () => {
    page.search.set('Ana');
    page.edit('replace');
    page.amount.set('3');
    page.review();
    page.save();
    expect(service.assignBulk).toHaveBeenCalledWith(
      'c1',
      ['s1', 's2'],
      '3.0000',
      expect.any(String),
    );
    expect(service.topUpAll).not.toHaveBeenCalled();
  });

  it('retains the key when an uncertain absolute assignment is retried', () => {
    service.assign.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    edit();
    page.save();
    const key: unknown = service.assign.mock.calls[0][3];
    page.review();
    page.save();
    expect(service.assign.mock.calls[1][3]).toBe(key);
    page.amount.set('11');
    page.review();
    page.save();
    expect(service.assign.mock.calls[2][3]).not.toBe(key);
  });

  it('uses true top-up commands and excludes inactive students', () => {
    page.edit('add');
    page.amount.set('2');
    page.review();
    page.save();
    const commands = service.topUpAll.mock.calls[0][1] as { studentId: string; key: string }[];
    expect(commands.map(command => command.studentId)).toEqual(['s1', 's2']);
    for (const command of commands) expect(typeof command.key).toBe('string');
    expect(service.topUpAll.mock.calls[0][0]).toBe('c1');
    expect(service.topUpAll.mock.calls[0][2]).toBe('2.0000');
    expect(service.assignBulk).not.toHaveBeenCalled();
    expect(page.editing()).toBeNull();
  });

  it('retries only failed top-ups with their original UUIDs after partial success', () => {
    service.topUpAll
      .mockReturnValueOnce(
        of([
          { studentId: 's1', success: true },
          { studentId: 's2', success: false, status: 503 },
        ]),
      )
      .mockReturnValueOnce(of([{ studentId: 's2', success: true }]));
    page.edit('add');
    page.amount.set('2');
    page.review();
    page.save();
    expect(page.formError()).toContain('pendiente');
    expect(page.editing()).not.toBeNull();
    const run = page.topUpRun();
    expect(run?.completed.has('s1')).toBe(true);
    expect(page.previewChange()?.count).toBe(1);
    page.review();
    page.save();
    expect(service.topUpAll.mock.calls[1][1]).toEqual([
      { studentId: 's2', key: run?.keys.get('s2') },
    ]);
    expect(page.topUpRun()).toBeNull();
    expect(page.editing()).toBeNull();
  });

  it('rejects a zero top-up and an operation exceeding the available pool', () => {
    page.edit('add');
    page.amount.set('0');
    page.review();
    expect(page.amountError()).toContain('mayor que cero');
    page.amount.set('10');
    page.review();
    expect(page.amountError()).toContain('no alcanza');
    expect(page.confirm()).toBe(false);
    expect(service.topUpAll).not.toHaveBeenCalled();
  });

  it('uses the shared help beside the field, not inside its label', () => {
    page.edit('single', 's1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-help-hint')).not.toBeNull();
    expect(host.querySelector('label app-help-hint')).toBeNull();
    expect(page.allocationHelp()).toHaveLength(3);
  });

  it('blocks duplicate submissions and ignores stale results after a cohort change', () => {
    const pending = new Subject<unknown>();
    service.assign.mockReturnValue(pending);
    edit();
    page.save();
    page.save();
    expect(service.assign).toHaveBeenCalledOnce();
    cohort.set({ id: 'c2', aiEnabled: true });
    fixture.detectChanges();
    pending.next({});
    expect(page.saved()).toBe('');
    expect(page.editing()).toBeNull();
    expect(budget.reload).not.toHaveBeenCalled();
    pending.complete();
  });
  it.each(['ACTIVE', 'VALIDATED', 'CONFIRMED', 'ENROLLED', ' confirmed ', 'validated', 'active'])(
    'allows assignments for enrolled students with status %s',
    status => {
      const current = roster.value();
      if (!current) throw new Error('Roster fixture missing');
      roster.value.set({
        ...current,
        students: current.students.map(student =>
          student.userId === 's1' ? { ...student, status } : student,
        ),
      });
      fixture.detectChanges();
      page.edit('single', 's1');
      expect(page.editing()?.id).toBe('s1');
    },
  );

  it.each(['PENDING', 'REJECTED', 'WITHDRAWN', 'INACTIVE'])(
    'rejects assignments for status %s',
    status => {
      const current = roster.value();
      if (!current) throw new Error('Roster fixture missing');
      roster.value.set({
        ...current,
        students: current.students.map(student =>
          student.userId === 's1' ? { ...student, status } : student,
        ),
      });
      fixture.detectChanges();
      page.edit('single', 's1');
      expect(page.editing()).toBeNull();
    },
  );

  it.each([
    { fullName: '', firstName: undefined, lastName: undefined, expected: '—' },
    { fullName: '   ', firstName: 'Bruno', lastName: undefined, expected: 'Bruno' },
    { fullName: undefined, firstName: ' ', lastName: ' ', expected: '—' },
  ])('uses the shared name fallback for $expected', ({ expected, ...names }) => {
    roster.value.update(
      value =>
        value && {
          ...value,
          students: value.students.map(student =>
            student.userId === 's1' ? { ...student, ...names } : student,
          ),
        },
    );
    expect(page.allRows().find(row => row.id === 's1')?.name).toBe(expected);
    expect(text()).not.toContain('undefined');
  });

  it('retains off-roster allocations as read-only history and excludes them from bulk writes', () => {
    assignments.value.update(
      value =>
        value && {
          ...value,
          items: [
            ...value.items,
            {
              studentId: 'former',
              allocatedUsd: '2.0000',
              consumedUsd: '1.0000',
              remainingUsd: '1.0000',
              minimumUsd: '1.0000',
            },
          ],
        },
    );
    expect(page.historicalCount()).toBe(1);
    expect(page.rows().find(row => row.id === 'former')).toMatchObject({
      active: false,
      rosterMissing: true,
      allocated: '2.0000',
    });
    expect(text()).toContain('Siguen contando en el presupuesto');
    page.edit('single', 'former');
    expect(page.editing()).toBeNull();
    page.edit('replace');
    page.amount.set('3');
    page.review();
    page.save();
    expect(service.assignBulk).toHaveBeenCalledWith(
      'c1',
      ['s1', 's2'],
      '3.0000',
      expect.any(String),
    );
  });

  it('sorts through real kit header clicks across pages while preserving exact monetary strings', () => {
    const students = roster.value()!.students;
    roster.value.update(
      value =>
        value && {
          ...value,
          students: Array.from({ length: 12 }, (_, index) => ({
            ...students[0],
            id: `membership-${index}`,
            userId: `s${index}`,
            fullName: `Alumno ${index}`,
          })),
          expectedCount: 12,
        },
    );
    assignments.value.update(
      value =>
        value && {
          ...value,
          items: Array.from({ length: 11 }, (_, index) => ({
            studentId: `s${index}`,
            allocatedUsd: `9007199254740993.${String(index).padStart(4, '0')}`,
            consumedUsd: '0.0000',
            remainingUsd: '0.0000',
            minimumUsd: '0.0000',
          })),
        },
    );
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const table = host.querySelector('section[aria-labelledby="students"] generic-table')!;
    const header = Array.from(table.querySelectorAll<HTMLButtonElement>('th button')).find(button =>
      button.textContent?.includes(page.t('allocated')),
    )!;
    const visibleNames = (): string[] =>
      Array.from(table.querySelectorAll('tbody tr')).map(
        row => row.querySelector('td')?.textContent?.trim() ?? '',
      );
    header.click();
    fixture.detectChanges();
    expect(visibleNames()[0]).toBe('Alumno 10');
    expect(header.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(page.rows()[0].allocated).toBe('9007199254740993.0010');
    expect(typeof page.rows()[0].allocatedRank).toBe('number');
    page.changePage(1);
    fixture.detectChanges();
    expect(visibleNames()).toEqual(['Alumno 0', 'Alumno 11']);
    header.click();
    fixture.detectChanges();
    expect(page.page()).toBe(0);
    expect(visibleNames()[0]).toBe('Alumno 0');
    expect(header.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(page.filtered().at(-1)?.allocated).toBeNull();
    expect(
      host.querySelectorAll('section[aria-labelledby="students"] generic-pagination'),
    ).toHaveLength(1);
  });

  it('shows a partial top-up after cancellation and explicitly resumes only pending recipients', () => {
    service.topUpAll
      .mockReturnValueOnce(
        of([
          { studentId: 's1', success: true },
          { studentId: 's2', success: false, status: 503 },
        ]),
      )
      .mockReturnValueOnce(of([{ studentId: 's2', success: true }]));
    page.edit('add');
    page.amount.set('2');
    page.review();
    page.save();
    const pendingKey = page.topUpRun()?.keys.get('s2');
    page.closeEditor();
    expect(text()).toContain('1 confirmados y 1 pendientes');
    expect(text()).toContain(page.t('resumeAdd'));
    page.edit('add');
    expect(page.amount()).toBe('2.0000');
    expect(text()).toContain('1 confirmados y 1 pendientes');
    page.amount.set('3');
    page.review();
    expect(page.confirm()).toBe(false);
    expect(page.amountError()).toBe(page.t('pendingRunChanged'));
    page.amount.set('2');
    page.review();
    page.save();
    expect(service.topUpAll.mock.calls[1][1]).toEqual([{ studentId: 's2', key: pendingKey }]);
    expect(page.topUpRun()).toBeNull();
  });

  function partialTopUp(): void {
    service.topUpAll.mockReturnValueOnce(
      of([
        { studentId: 's1', success: true },
        { studentId: 's2', success: false, status: 503 },
      ]),
    );
    page.edit('add');
    page.amount.set('2');
    page.review();
    page.save();
  }

  it('resumes a partial top-up after the roster changes, keeping the original keys', () => {
    partialTopUp();
    const pendingKey = page.topUpRun()?.keys.get('s2');
    const current = roster.value();
    if (!current) throw new Error('Roster fixture missing');
    roster.value.set({
      ...current,
      students: [
        ...current.students,
        {
          id: 'membership-4',
          userId: 's4',
          fullName: 'Dana',
          email: '',
          role: 'STUDENT',
          status: 'ACTIVE',
        },
      ],
    });
    fixture.detectChanges();
    service.topUpAll.mockReturnValueOnce(of([{ studentId: 's2', success: true }]));
    page.review();
    expect(page.amountError()).toBe('');
    page.save();
    expect(service.topUpAll.mock.calls[1][1]).toEqual([{ studentId: 's2', key: pendingKey }]);
    expect(page.topUpRun()).toBeNull();
  });

  it('discards a pending top-up so another amount can start', () => {
    partialTopUp();
    page.confirmDiscard.set(true);
    page.discardTopUp();
    expect(page.topUpRun()).toBeNull();
    page.amount.set('3');
    page.review();
    expect(page.amountError()).toBe('');
  });

  it('keeps the pending keys and the in-flight top-up after leaving the page', async () => {
    const pending = new Subject<{ studentId: string; success: boolean; status?: number }[]>();
    service.topUpAll.mockReturnValueOnce(pending);
    page.edit('add');
    page.amount.set('2');
    page.review();
    page.save();
    const keys = page.topUpRun()?.keys;
    fixture.destroy();
    pending.next([
      { studentId: 's1', success: true },
      { studentId: 's2', success: false, status: 503 },
    ]);
    pending.complete();

    fixture = TestBed.createComponent(CohortAiConsumptionPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.topUpRun()?.keys).toBe(keys);
    expect(page.topUpRun()?.completed.has('s1')).toBe(true);
    expect(page.saving()).toBe(false);
  });

  it.each([
    { from: '', to: '2026-10-22', field: 'from', index: 0 },
    { from: '2026-10-01', to: '', field: 'to', index: 1 },
    { from: '2026-10-22', to: '2026-10-01', field: 'to', index: 1 },
  ] as const)(
    'focuses $field for the invalid range and clears feedback on edit',
    async ({ from, to, field, index }) => {
      page.setDate('from', from);
      page.setDate('to', to);
      const applied = page.range();
      page.applyRange();
      fixture.detectChanges();
      await fixture.whenStable();
      const inputs = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        '.filters input',
      );
      expect(document.activeElement).toBe(inputs[index]);
      expect(inputs[index].getAttribute('aria-invalid')).toBe('true');
      expect(page.invalidRangeField()).toBe(field);
      inputs[index].value = '2026-10-22';
      inputs[index].dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      expect(page.rangeError()).toBe(false);
      expect(page.range()).toEqual(applied);
    },
  );

  it.each([
    { error: 'idempotency_conflict', expected: 'idempotencyConflict' },
    { code: 'idempotency_key_reused', expected: 'idempotencyConflict' },
    { type: 'https://llm/errors/idempotency-conflict', expected: 'idempotencyConflict' },
    { error: 'budget_exceeded', expected: 'insufficient' },
    { type: 'https://llm/errors/budget-exceeded', expected: 'insufficient' },
    { code: 'another_conflict', expected: 'conflict' },
  ])('distinguishes HTTP 409 $expected', ({ expected, ...problem }) => {
    expect(page.describeError(new HttpErrorResponse({ status: 409, error: problem }))).toBe(
      page.t(expected),
    );
    const wrapped = new ApiError(
      { type: '', title: '', detail: '', status: 409, instance: '', requestId: '', ...problem },
      null,
    );
    expect(page.describeError(wrapped)).toBe(page.t(expected));
  });

  it('names what a 422 refused instead of a fixed message', () => {
    const below = new HttpErrorResponse({
      status: 422,
      error: { error: 'invalid_amount', minimumUsd: '2.5000' },
    });
    expect(page.describeError(below)).toContain(page.money('2.5000'));
    expect(page.describeError(below)).not.toBe(page.t('minimum'));

    const invalid = new HttpErrorResponse({ status: 422, error: { error: 'invalid_amount' } });
    expect(page.describeError(invalid)).toBe(
      page.i18n.t('admin.aiConsumption.errors.invalidAmount'),
    );

    // Without a code the screen keeps its own explanation.
    expect(page.describeError(new HttpErrorResponse({ status: 422 }))).toBe(page.t('minimum'));

    // The interceptor may wrap the problem in an ApiError: it reads the same.
    const extension = { error: 'invalid_amount', minimumUsd: '2.5000' };
    const wrapped = new ApiError(
      { type: '', title: '', detail: '', status: 422, instance: '', requestId: '', ...extension },
      null,
    );
    expect(page.describeError(wrapped)).toBe(page.describeError(below));
  });

  it.each([500, 501])(
    'enforces the documented bulk recipient limit for %s active students',
    count => {
      const template = roster.value()!.students[0];
      roster.value.update(
        value =>
          value && {
            ...value,
            students: Array.from({ length: count }, (_, index) => ({
              ...template,
              id: `m-${index}`,
              userId: `u-${index}`,
            })),
            expectedCount: count,
          },
      );
      assignments.value.update(value => value && { ...value, items: [] });
      budget.value.update(value => value && { ...value, availableUsd: '1000.0000' });
      page.edit('replace');
      page.amount.set('1');
      page.review();
      expect(page.confirm()).toBe(count === 500);
      expect(page.amountError()).toBe(count === 500 ? '' : page.t('tooMany'));
      expect(service.assignBulk).not.toHaveBeenCalled();
    },
  );
  it('links to course credits without replacing budget management', () => {
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[href="/courses/c1/ai-consumption/credits"]',
    );
    expect(link?.textContent).toContain('Créditos');
    expect(service.assign).not.toHaveBeenCalled();
    expect(service.assignBulk).not.toHaveBeenCalled();
  });

  it.each([0, 2])(
    'shows loaded students but blocks allocations while the roster is incomplete (pending=%s)',
    pendingPages => {
      const current = roster.value()!;
      roster.value.set({
        ...current,
        complete: false,
        students: current.students.slice(0, 1),
        pendingPages,
        failedPages: pendingPages ? [] : [1],
      });
      expect(text()).toContain('Ana Pérez');
      expect(text()).toContain('Se muestran 1 de 3 alumnos');
      expect(page.canAssign()).toBe(false);
      expect(page.historicalCount()).toBe(0);
      page.edit('single', 's1');
      expect(page.editing()).toBeNull();
      page.edit('replace');
      expect(page.editing()).toBeNull();
      page.edit('add');
      expect(page.editing()).toBeNull();
      expect(service.assign).not.toHaveBeenCalled();
      expect(service.assignBulk).not.toHaveBeenCalled();
      expect(service.topUpAll).not.toHaveBeenCalled();
    },
  );

  it('does not classify an allocated student from a missing page as a former student', () => {
    const current = roster.value()!;
    roster.value.set({ ...current, complete: false, students: [], pendingPages: 1 });
    expect(page.allRows()).toEqual([]);
    expect(text()).not.toContain(page.t('formerStudent'));
    roster.value.set(current);
    expect(page.canAssign()).toBe(true);
    expect(page.rows().find(row => row.id === 's1')?.name).toBe('Ana Pérez');
  });

  it('offers retry beside the partial roster without hiding its valid rows', () => {
    roster.value.update(value => value && { ...value, complete: false, failedPages: [1] });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(
      host.querySelector('section[aria-labelledby="students"] generic-table')?.textContent,
    ).toContain('Ana Pérez');
    expect(text()).toContain(page.t('rosterIncompleteTitle'));
    const retry = [...host.querySelectorAll<HTMLButtonElement>('generic-callout button')].find(
      button => button.textContent?.trim() === page.t('retry'),
    );
    expect(retry).toBeDefined();
    page.page.set(2);
    retry!.click();
    expect(page.page()).toBe(0);
    expect(roster.reload).toHaveBeenCalled();
    expect(assignments.reload).toHaveBeenCalled();
  });

  it('does not submit an already-open editor if the roster becomes incomplete', () => {
    page.edit('single', 's1');
    page.amount.set('6');
    roster.value.update(value => value && { ...value, complete: false, pendingPages: 1 });
    page.review();
    page.save();
    expect(page.confirm()).toBe(false);
    expect(service.assign).not.toHaveBeenCalled();
    expect(page.amount()).toBe('6');
  });
  it('does not read the throwing value of an errored native roster resource', () => {
    roster.error.set(new HttpErrorResponse({ status: 503 }));
    const value = vi.spyOn(roster, 'value').mockImplementation(() => {
      throw new Error('Resource is in error state');
    });
    try {
      expect(() => text()).not.toThrow();
      expect(page.canAssign()).toBe(false);
      expect(text()).toContain(page.t('loadError'));
    } finally {
      value.mockRestore();
    }
  });
});
