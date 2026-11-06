import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, Subject } from 'rxjs';
import { type Mock, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { AiQuizError, AiQuizProgress, AiQuizResult } from '../../data-access/ai-quiz.rules';
import { AiQuizService } from '../../data-access/ai-quiz.service';
import {
  DEFAULT_GENERATION_FORM,
  GenerationFormValue,
} from '../../data-access/question-generator.rules';
import { QuestionGeneratorService } from '../../data-access/question-generator.service';
import { GenerationRequestFormComponent } from '../generation-request-form/generation-request-form.component';
import { AiQuizDialogComponent } from './ai-quiz-dialog.component';

const COHORT = 'c-1';
const DOCUMENTS = [
  { id: 'doc-1', name: 'Apuntes.pdf', pageCount: 12 },
  { id: 'doc-2', name: 'Guia.pdf', pageCount: 3 },
];

const RESULT: AiQuizResult = {
  requestId: 'req-1',
  items: [],
  imports: [],
  skipped: 0,
};

/** The dialog of "Crear con IA" with the generator and the flow replaced by stubs. */
describe('AiQuizDialogComponent', () => {
  let fixture: ComponentFixture<AiQuizDialogComponent>;
  let flow: Subject<AiQuizResult>;
  let unsubscribed: boolean;
  let run: Mock<AiQuizService['run']>;
  let report: (progress: AiQuizProgress) => void;
  let materialCohort: (() => string | undefined) | undefined;
  let documents: typeof DOCUMENTS;
  const completed = vi.fn();
  const reviewDraft = vi.fn();

  beforeEach(() => {
    flow = new Subject<AiQuizResult>();
    unsubscribed = false;
    documents = DOCUMENTS;
    completed.mockReset();
    reviewDraft.mockReset();
    run = vi.fn<AiQuizService['run']>((_cohort, _payload, _key, onProgress) => {
      report = onProgress;
      // Telling when the dialog unsubscribes, as cancelling does.
      return new Observable<AiQuizResult>(subscriber => {
        const subscription = flow.subscribe(subscriber);
        return (): void => {
          unsubscribed = true;
          subscription.unsubscribe();
        };
      });
    });
    TestBed.configureTestingModule({
      imports: [AiQuizDialogComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AiQuizService, useValue: { run } },
        {
          provide: QuestionGeneratorService,
          useValue: {
            materialResource: (cohort: () => string | undefined): object => {
              materialCohort = cohort;
              return {
                isLoading: (): boolean => false,
                hasValue: (): boolean => true,
                value: (): object => ({ items: documents }),
              };
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(AiQuizDialogComponent);
    fixture.componentRef.setInput('cohortId', COHORT);
    fixture.componentInstance.completed.subscribe(completed);
    fixture.componentInstance.reviewDraft.subscribe(reviewDraft);
  });

  const openDialog = (): void => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const requestForm = (): GenerationRequestFormComponent =>
    fixture.debugElement.query(By.directive(GenerationRequestFormComponent))
      .componentInstance as GenerationRequestFormComponent;
  const fillForm = (overrides: Partial<GenerationFormValue> = {}): void => {
    requestForm().value.set({
      ...DEFAULT_GENERATION_FORM,
      documents: [{ documentId: 'doc-1', pageFrom: null, pageTo: null }],
      ...overrides,
    });
    fixture.detectChanges();
  };
  const submit = (): void => {
    requestForm().submitted.emit();
    fixture.detectChanges();
  };
  const click = (label: string): void => {
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      candidate => candidate.textContent?.trim() === label,
    );
    button!.click();
    fixture.detectChanges();
  };

  it('links the requests of the course in the generator, in another tab so the quiz is kept', () => {
    openDialog();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.history-link',
    );

    expect(link?.getAttribute('href')).toBe(
      '/challenges/theoretical/generator?course=c-1&tab=history',
    );
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener');
    expect(link?.textContent).toContain('Ver tus pedidos en el generador');
    // The new tab is said in words too, not only by the icon or the behavior.
    expect(link?.textContent).toContain('(se abre en otra pestaña)');
  });

  it('hides the link while the quiz is being generated', () => {
    openDialog();
    fillForm();
    submit();

    expect((fixture.nativeElement as HTMLElement).querySelector('a.history-link')).toBeNull();
  });

  it('reads the material of the course only while it is open', () => {
    fixture.detectChanges();
    expect(materialCohort?.()).toBeUndefined();
    openDialog();
    expect(materialCohort?.()).toBe(COHORT);
  });

  it('asks for the quiz with the same form as the generator, and says the quiz is saved later', () => {
    openDialog();
    expect(text()).toContain('Crear cuestionario con IA');
    expect(text()).toContain('El cuestionario recién se crea cuando lo guardás');
    expect(requestForm()).toBeTruthy();
  });

  it('says so when the course has no material, instead of showing a form that cannot be sent', () => {
    documents = [];
    openDialog();
    expect(text()).toContain('Este curso no tiene material');
    expect(fixture.debugElement.query(By.directive(GenerationRequestFormComponent))).toBeNull();
  });

  it('does not start while the form is invalid and shows what to fix', () => {
    openDialog();
    submit();
    expect(run).not.toHaveBeenCalled();
    expect(text()).toContain('Elegí al menos un documento');
  });

  it('starts the flow with the course, the payload and a key, and shows its steps (CA1)', () => {
    openDialog();
    fillForm();
    submit();
    expect(run).toHaveBeenCalledTimes(1);
    const [cohort, payload, key] = run.mock.calls[0];
    expect(cohort).toBe(COHORT);
    expect(payload).toMatchObject({
      kind: 'THEORY',
      totalQuestions: 10,
      documents: [{ documentId: 'doc-1' }],
    });
    expect(key).toEqual(expect.any(String));
    expect(text()).toContain('Enviando el pedido');

    report({ stage: 'reviewing', done: 2, total: 5 });
    fixture.detectChanges();
    expect(text()).toContain('Revisando las preguntas (2 de 5)');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="status"]')?.textContent,
    ).toContain('Revisando las preguntas (2 de 5)');
  });

  it('closes and hands the result back when the flow ends (CA2)', () => {
    openDialog();
    fillForm();
    submit();
    flow.next(RESULT);
    fixture.detectChanges();
    expect(completed).toHaveBeenCalledWith(RESULT);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('stops following when the professor cancels, and goes back to the form', () => {
    openDialog();
    fillForm();
    submit();
    click('Cancelar');
    expect(unsubscribed).toBe(true);
    expect(fixture.debugElement.query(By.directive(GenerationRequestFormComponent))).not.toBeNull();
  });

  it('tells a failed generation and keeps the dialog open, with nothing handed back (CA4)', () => {
    openDialog();
    fillForm();
    submit();
    flow.error(new AiQuizError('generation', 'req-1', 'INSUFFICIENT_MATERIAL'));
    fixture.detectChanges();
    expect(text()).toContain('No se pudo crear el cuestionario');
    expect(text()).toContain('El material elegido no alcanzó');
    expect(completed).not.toHaveBeenCalled();
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('takes the professor to the draft when it was left to review by hand', () => {
    openDialog();
    fillForm();
    submit();
    flow.error(new AiQuizError('nothing', 'req-9'));
    fixture.detectChanges();
    click('Revisar el borrador');
    expect(reviewDraft).toHaveBeenCalledWith('req-9');
  });

  it('asks again with the same key after a failure that can be repeated (CA5)', () => {
    openDialog();
    fillForm();
    submit();
    const firstKey = run.mock.calls[0][2];
    flow.error(new HttpErrorResponse({ status: 0 }));
    fixture.detectChanges();
    click('Volver al pedido');
    flow = new Subject<AiQuizResult>();
    submit();
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][2]).toBe(firstKey);
  });

  it('uses a new key when the failure would repeat with the same request', () => {
    openDialog();
    fillForm();
    submit();
    const firstKey = run.mock.calls[0][2];
    flow.error(new AiQuizError('generation', 'req-1', 'INSUFFICIENT_MATERIAL'));
    fixture.detectChanges();
    click('Volver al pedido');
    flow = new Subject<AiQuizResult>();
    submit();
    expect(run.mock.calls[1][2]).not.toBe(firstKey);
  });
});
