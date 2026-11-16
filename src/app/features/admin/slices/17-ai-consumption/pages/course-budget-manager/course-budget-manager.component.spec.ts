import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  BUDGET_COURSE as COURSE,
  budgetFixture,
  poolFixture,
} from '../../testing/course-budget.fixture';
import { CourseBudgetManagerComponent } from './course-budget-manager.component';

const BASE = `/api/llm/courses/${COURSE}/ai-budget`;
const PUT = `/api/llm/admin/courses/${COURSE}/ai-budget`;

/**
 * The whole review, confirmation and reconciliation flow is covered through the Backoffice page
 * (`ai-credits-course-budget.spec.ts`); this spec covers what the manager decides on its own,
 * whichever route hosts it.
 */
describe('CourseBudgetManagerComponent', () => {
  let fixture: ComponentFixture<CourseBudgetManagerComponent>;
  let http: HttpTestingController | undefined;
  const allowed = signal(true);
  const toast = { success: vi.fn(), info: vi.fn() };

  function step(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    fixture.detectChanges();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    step();
  }
  function reads(total = '10.0000', version = 1): void {
    http!.expectOne(BASE).flush(budgetFixture(COURSE, total, version));
    http!.expectOne(`${BASE}/credits`).flush(poolFixture(COURSE, version));
  }
  async function create(
    inputs: {
      managed?: boolean;
      teacherFunded?: boolean;
      courseLabel?: string;
      canManage?: boolean;
    } = {},
  ): Promise<CourseBudgetManagerComponent> {
    allowed.set(inputs.canManage ?? true);
    TestBed.configureTestingModule({
      imports: [CourseBudgetManagerComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(),
        provideSystemSettingsTesting(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'manageCourseAiBudget' && allowed(),
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CourseBudgetManagerComponent);
    fixture.componentRef.setInput('cohortId', COURSE);
    fixture.componentRef.setInput('courseLabel', inputs.courseLabel ?? 'Curso Demo · Activo');
    fixture.componentRef.setInput('managed', inputs.managed ?? false);
    fixture.componentRef.setInput('teacherFunded', inputs.teacherFunded ?? false);
    step();
    reads();
    await settle();
    return fixture.componentInstance;
  }
  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
  afterEach(() => {
    http?.verify({ ignoreCancelled: true });
    http = undefined;
  });

  it('shows the budget and offers to replace the total to whoever manages it', async () => {
    const manager = await create();
    expect(manager.budgetWritable()).toBe(true);
    expect(text()).toContain('admin.aiConsumption.credits.budget.modify');
    expect(text()).toContain('US$ 10,00');
  });

  it('shows the budget read-only without the budget capability', async () => {
    const manager = await create({ canManage: false });
    expect(manager.budgetWritable()).toBe(false);
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.modify');
    manager.openBudgetEditor();
    step();
    http!.expectNone(BASE);
  });

  it('keeps the editor in MANAGED, where the service still takes the total, with a note', async () => {
    const manager = await create({ managed: true });
    expect(manager.budgetWritable()).toBe(true);
    expect(text()).toContain('admin.aiConsumption.credits.budget.managedHint');
    expect(text()).toContain('admin.aiConsumption.credits.budget.modify');
  });

  it('does not offer the editor once an approved teacher contribution is known, and says why', async () => {
    const manager = await create({ managed: true, teacherFunded: true });
    expect(manager.budgetWritable()).toBe(false);
    expect(text()).toContain('admin.aiConsumption.credits.budget.managedByContributions');
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.modify');
  });

  it('stops offering the editor after the service refuses a change because teachers fund it', async () => {
    const manager = await create({ managed: true });
    manager.openBudgetEditor();
    step();
    reads();
    await settle();
    manager.reviewBudget({ totalUsd: '15,00', reason: 'Ampliación autorizada' });
    step();
    reads();
    await settle();
    manager.confirmBudgetChange();
    http!
      .expectOne(PUT)
      .flush(
        { code: 'economic_contract_upgrade_required' },
        { status: 409, statusText: 'Conflict' },
      );
    step();
    expect(manager.lockedByContributions()).toBe(true);
    expect(manager.budgetWritable()).toBe(false);
    expect(manager.budgetNotice()).toBe('contributionsManaged');
  });

  it('waits for the course name before writing, since the confirmation names it', async () => {
    const manager = await create({ courseLabel: '' });
    expect(manager.budgetWritable()).toBe(false);
    expect(text()).toContain('admin.aiConsumption.credits.budget.courseUnavailable');
  });

  it('tells the host once a change is saved, and reads the budget again', async () => {
    const manager = await create();
    let saved = 0;
    manager.saved.subscribe(() => saved++);
    manager.openBudgetEditor();
    step();
    reads();
    await settle();
    manager.reviewBudget({ totalUsd: '15,00', reason: 'Ampliación autorizada' });
    step();
    reads();
    await settle();
    expect(manager.budgetPhase()).toBe('confirming');
    manager.confirmBudgetChange();
    const put = http!.expectOne(PUT);
    expect(put.request.body).toEqual({ total_usd: '15.0000', reason: 'Ampliación autorizada' });
    put.flush(budgetFixture(COURSE, '15.0000', 2));
    expect(saved).toBe(1);
    step();
    reads('15.0000', 2);
    await settle();
    expect(manager.needsLeaveCheck()).toBe(false);
  });

  it('asks before leaving with a draft, and lets go without one', async () => {
    const manager = await create();
    await expect(manager.canLeave()).resolves.toBe(true);
    manager.openBudgetEditor();
    step();
    reads();
    await settle();
    manager.budgetDirty.set(true);
    expect(manager.needsLeaveCheck()).toBe(true);
    const leaving = manager.canLeave();
    expect(manager.budgetDiscardOpen()).toBe(true);
    manager.decideBudgetDiscard(true);
    await expect(leaving).resolves.toBe(true);
    expect(manager.budgetEditorOpen()).toBe(false);
  });
});
