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
    pending: vi.fn(() => undefined as CourseCreditCommand | undefined),
    execute: vi.fn((_command: CourseCreditCommand) => of({ policyVersion: 'CREDITS_V1' })),
  };
  async function create(): Promise<void> {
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
    fixture.componentRef.setInput('poolReady', true);
    fixture.detectChanges();
  }
  function draft(): CourseCreditAdministrationComponent {
    const page = fixture.componentInstance;
    page.selected.set(['a']);
    page.credits.set('50000');
    page.reason.set('Authorized allocation');
    fixture.detectChanges();
    return page;
  }
  beforeEach(() => {
    vi.clearAllMocks();
    commands.pending.mockReturnValue(undefined);
    commands.execute.mockReturnValue(of({ policyVersion: 'CREDITS_V1' }));
  });
  it('takes only active recipients, can choose all of them and says when none is chosen', async () => {
    await create();
    const page = draft();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Envío pendiente');
    page.selected.set(['a', 'gone']);
    fixture.detectChanges();
    expect(page.recipients()).toEqual(['a']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      '1 alumno(s) seleccionado(s)',
    );
    page.query.set('an');
    page.toggleAll(true);
    expect(page.recipients()).toEqual(['a', 'b']);
    expect(page.allSelected()).toBe(true);
    // Everyone chosen: the search and its matches are gone.
    expect(page.query()).toBe('');
    page.clearSelection();
    page.review();
    expect(page.recipientError()).toContain('al menos un alumno');
    expect(page.confirming()).toBe(false);
  });
  it('chooses everyone once even when the roster repeats a student', async () => {
    await create();
    fixture.componentRef.setInput('students', [
      { id: 'a', name: 'Ana' },
      { id: 'b', name: 'Bruno' },
      { id: 'a', name: 'Ana' },
    ]);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.toggleAll(true);
    expect(page.recipients()).toEqual(['a', 'b']);
    expect(page.allSelected()).toBe(true);
  });
  it('finds students by name, accents and case aside, and picks several of them', async () => {
    await create();
    fixture.componentRef.setInput(
      'students',
      Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, name: `Alumna Pérez ${i}` })),
    );
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.query.set('PEREZ');
    fixture.detectChanges();
    expect(page.shownMatches()).toHaveLength(8);
    expect(page.matchCount()).toBe(12);
    page.toggle('s3', true);
    page.toggle('s7', true);
    page.toggle('s1', true);
    fixture.detectChanges();
    expect(page.recipients()).toEqual(['s1', 's3', 's7']);
    expect(page.chips().map(chip => chip.name)).toEqual([
      'Alumna Pérez 1',
      'Alumna Pérez 3',
      'Alumna Pérez 7',
    ]);
    page.toggle('s3', false);
    expect(page.recipients()).toEqual(['s1', 's7']);
    page.query.set('nadie');
    fixture.detectChanges();
    expect(page.shownMatches()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ningún alumno activo');
  });
  it('sends an allocation without comments, but asks for them in a top-up', async () => {
    await create();
    const page = draft();
    page.mode.set('allocation');
    page.reason.set('');
    fixture.detectChanges();
    expect(page.valid()).toBe(true);
    page.mode.set('topUp');
    fixture.detectChanges();
    expect(page.valid()).toBe(false);
    page.review();
    expect(page.reasonError()).toContain('comentario');
    expect(page.confirming()).toBe(false);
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
      mode: 'topUp',
      credits: '50000',
      reason: 'Authorized allocation',
    });
    expect(saved).toHaveBeenCalledOnce();
  });
  it('clears the sent values after a success and keeps saying it, so a top-up is not sent twice', async () => {
    await create();
    const page = draft();
    page.mode.set('topUp');
    fixture.detectChanges();
    page.review();
    page.save();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(commands.execute).toHaveBeenCalledOnce();
    expect([page.selected(), page.credits(), page.reason()]).toEqual([[], '', '']);
    expect(page.success()).toBe(true);
    expect(page.amountError()).toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Operación confirmada');
    // The cleared form cannot repeat the operation.
    page.review();
    page.save();
    expect(commands.execute).toHaveBeenCalledOnce();
    // A new edit hides the previous success.
    page.credits.set('100');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.success()).toBe(false);
  });
  it('confirms an incremental bulk with an exact total and reason', async () => {
    await create();
    const page = draft();
    page.toggleAll(true);
    page.review();
    expect(page.mode()).toBe('topUp');
    expect(page.confirmation()).toContain('100.000');
    expect(page.confirmation()).toContain('Authorized allocation');
    page.save();
    expect(commands.execute.mock.calls[0]?.[0]).toMatchObject({
      studentIds: ['a', 'b'],
      mode: 'topUp',
    });
  });
  it('pages through every search match', async () => {
    await create();
    fixture.componentRef.setInput(
      'students',
      Array.from({ length: 19 }, (_, i) => ({ id: String(i), name: 'Ana ' + i })),
    );
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.query.set('Ana');
    fixture.detectChanges();
    page.matchPage.set(2);
    expect(page.shownMatches()).toHaveLength(3);
    page.toggle('18', true);
    expect(page.recipients()).toEqual(['18']);
  });
  it('locks editing and retries the immutable pending payload after navigation', async () => {
    const pending: CourseCreditCommand = {
      subjectId: 'teacher',
      cohortId: 'course',
      studentIds: ['b'],
      mode: 'topUp',
      credits: '10',
      reason: 'Original',
    };
    commands.pending.mockReturnValue(pending);
    await create();
    const page = fixture.componentInstance;
    page.credits.set('9990');
    page.reason.set('Changed');
    page.toggle('a', true);
    expect(page.editable()).toBe(false);
    expect(page.recipients()).toEqual([]);
    page.review();
    expect(page.confirming()).toBe(false);
    page.retry();
    page.save();
    expect(commands.execute).toHaveBeenCalledWith(pending);
  });
  it('blocks new writes without an authoritative configured pool', async () => {
    await create();
    const page = draft();
    fixture.componentRef.setInput('poolReady', false);
    fixture.detectChanges();
    page.review();
    page.save();
    expect(commands.execute).not.toHaveBeenCalled();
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
  it('lets "Revisar" be pressed with the form incomplete and says what is missing', async () => {
    await create();
    const page = fixture.componentInstance;
    page.mode.set('topUp');
    fixture.detectChanges();
    const submit = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'generic-button button[type="submit"]',
    )!;

    expect(submit.disabled).toBe(false);
    submit.click();
    fixture.detectChanges();

    expect(page.recipientError()).toBe('Elegí al menos un alumno.');
    expect(page.reasonError()).not.toBe('');
    expect(page.confirming()).toBe(false);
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
    page.toggleAll(true);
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
