import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';

import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  type CourseCreditCommand,
  CourseCreditCommandsService,
} from '../../data-access/course-credit-commands.service';
import { CourseCreditAdministrationComponent } from './course-credit-administration.component';

describe('CourseCreditAdministrationComponent', () => {
  let fixture: ComponentFixture<CourseCreditAdministrationComponent>;
  const commands = {
    enabled: true,
    execute: vi.fn((_command: CourseCreditCommand) => of({ policyVersion: 'CREDITS_V1' })),
  };
  async function create(enabled = true): Promise<void> {
    commands.enabled = enabled;
    await TestBed.configureTestingModule({
      imports: [CourseCreditAdministrationComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CourseCreditCommandsService, useValue: commands },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseCreditAdministrationComponent);
    fixture.componentRef.setInput('scope', {
      subjectId: 'teacher',
      cohortId: 'course',
      granularity: 'day',
    });
    fixture.componentRef.setInput('students', [
      { id: 'a', name: 'Ana' },
      { id: 'b', name: 'Bruno' },
    ]);
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('rosterComplete', true);
    fixture.detectChanges();
  }
  function draft(): CourseCreditAdministrationComponent {
    const page = fixture.componentInstance;
    page.target.set('a');
    page.credits.set('50000');
    page.reason.set('Authorized allocation');
    fixture.detectChanges();
    return page;
  }
  beforeEach(() => {
    vi.clearAllMocks();
    commands.execute.mockReturnValue(of({ policyVersion: 'CREDITS_V1' }));
  });
  it('allows preparing a draft but blocks review and direct submission before deployment', async () => {
    await create(false);
    const page = draft();
    expect(page.valid()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Envío pendiente');
    page.review();
    page.save();
    expect(page.confirming()).toBe(false);
    expect(commands.execute).not.toHaveBeenCalled();
  });
  it('requires confirmation, emits a refresh after success and never calculates a balance', async () => {
    await create();
    const page = draft();
    const saved = vi.fn();
    page.saved.subscribe(saved);
    page.review();
    expect(page.confirming()).toBe(true);
    expect(commands.execute).not.toHaveBeenCalled();
    page.save();
    expect(commands.execute).toHaveBeenCalledWith({
      subjectId: 'teacher',
      cohortId: 'course',
      studentIds: ['a'],
      mode: 'allocation',
      credits: '50000',
      reason: 'Authorized allocation',
    });
    expect(saved).toHaveBeenCalledOnce();
  });
  it('assigns the same absolute total to all active recipients but restricts top-ups to one', async () => {
    await create();
    const page = draft();
    page.target.set('*');
    page.review();
    page.save();
    expect(commands.execute.mock.calls[0]?.[0]).toMatchObject({
      studentIds: ['a', 'b'],
      mode: 'allocation',
    });
    commands.execute.mockClear();
    page.mode.set('topUp');
    page.review();
    page.save();
    expect(page.valid()).toBe(false);
    expect(commands.execute).not.toHaveBeenCalled();
    page.target.set('b');
    page.review();
    page.save();
    expect(commands.execute.mock.calls[0]?.[0]).toMatchObject({ studentIds: ['b'], mode: 'topUp' });
  });
  it('blocks writes after a permission loss or incomplete roster', async () => {
    await create();
    const page = draft();
    page.review();
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();
    page.save();
    expect(commands.execute).not.toHaveBeenCalled();
    expect(page.confirming()).toBe(false);
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('rosterComplete', false);
    fixture.detectChanges();
    page.review();
    page.save();
    expect(commands.execute).not.toHaveBeenCalled();
  });
  it('blocks duplicate clicks and ignores a stale result after a course change', async () => {
    await create();
    const pending = new Subject<{ policyVersion: string }>();
    commands.execute.mockReturnValue(pending);
    const page = draft();
    const saved = vi.fn();
    page.saved.subscribe(saved);
    page.review();
    page.save();
    page.save();
    expect(commands.execute).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('scope', {
      subjectId: 'teacher',
      cohortId: 'next',
      granularity: 'day',
    });
    fixture.detectChanges();
    pending.next({ policyVersion: 'CREDITS_V1' });
    pending.complete();
    expect(saved).not.toHaveBeenCalled();
  });
  it('rejects invalid input and preserves a retryable failure', async () => {
    await create();
    const page = draft();
    page.credits.set('050000');
    page.review();
    page.save();
    expect(commands.execute).not.toHaveBeenCalled();
    page.credits.set('50000');
    commands.execute.mockReturnValue(throwError(() => new Error('Network')));
    page.review();
    page.save();
    expect(page.error()).toBeTruthy();
    expect(page.error()).not.toContain('Network');
    expect(page.saving()).toBe(false);
  });
  it.each(['reason', 'student_ids', 'credits'])(
    'marks only the server-reported field on 422: %s',
    async field => {
      await create();
      const page = draft();
      commands.execute.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { errors: [{ field, code: 'invalid', detail: 'PRIVATE' }] },
            }),
        ),
      );
      page.review();
      page.save();
      fixture.detectChanges();
      expect(!!page.amountError()).toBe(field === 'credits');
      expect(!!page.reasonError()).toBe(field === 'reason');
      expect(!!page.recipientError()).toBe(field === 'student_ids');
      expect(page.error()).not.toContain('PRIVATE');
      page.reason.set('Updated reason');
      fixture.detectChanges();
      expect(page.invalidFields().size).toBe(0);
    },
  );
  it('blocks credits over 13 digits and a reason over 500 characters before review', async () => {
    await create();
    const page = draft();
    page.credits.set('99999999999990');
    page.review();
    expect(page.amountError()).toContain('13 dígitos');
    expect(page.confirming()).toBe(false);
    page.credits.set('9999999999990');
    page.reason.set('x'.repeat(501));
    fixture.detectChanges();
    expect(page.reasonError()).toContain('500');
    expect(page.valid()).toBe(false);
    page.reason.set('x'.repeat(500));
    fixture.detectChanges();
    expect(page.reasonError()).toBe('');
    expect(page.valid()).toBe(true);
  });
  it('says an invalid amount as soon as it is typed, and an empty one only on review', async () => {
    await create();
    const page = draft();
    page.credits.set('12.5');
    fixture.detectChanges();
    expect(page.amountError()).toContain('13 dígitos');
    expect(page.valid()).toBe(false);
    page.credits.set('');
    fixture.detectChanges();
    expect(page.amountError()).toBe('');
    page.review();
    expect(page.amountError()).toContain('13 dígitos');
    page.credits.set('50000');
    fixture.detectChanges();
    expect(page.amountError()).toBe('');
  });
  it('blocks "all" over 500 students and says why, instead of splitting the operation', async () => {
    await create();
    fixture.componentRef.setInput(
      'students',
      Array.from({ length: 501 }, (_, i) => ({ id: `s${i}`, name: `Alumno ${i}` })),
    );
    const page = draft();
    page.target.set('*');
    fixture.detectChanges();
    expect(page.recipientError()).toContain('501');
    expect(page.valid()).toBe(false);
    page.review();
    page.save();
    expect(commands.execute).not.toHaveBeenCalled();
  });
  it('says how many credits the course still admits when the pool is exceeded', async () => {
    await create();
    const page = draft();
    // The body of the llm-service for a credit write over the pool (AiConsumptionExceptionHandler).
    commands.execute.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              status: 409,
              code: 'LLM_ALLOCATION_EXCEEDS_BUDGET',
              error: 'budget_exceeded',
              availableCredits: '12340',
              params: { availableCredits: '12340' },
              detail: 'PRIVATE',
            },
          }),
      ),
    );
    page.review();
    page.save();
    fixture.detectChanges();
    expect(page.error()).toContain('12.340');
    expect(page.error()).not.toContain('PRIVATE');
    expect(page.saving()).toBe(false);
  });
  it('keeps an unscoped 422 at form level instead of blaming the amount', async () => {
    await create();
    const page = draft();
    commands.execute.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    page.review();
    page.save();
    fixture.detectChanges();
    expect(page.error()).toBeTruthy();
    expect(page.amountError()).toBe('');
    expect(page.reasonError()).toBe('');
    expect(page.recipientError()).toBe('');
  });
});
