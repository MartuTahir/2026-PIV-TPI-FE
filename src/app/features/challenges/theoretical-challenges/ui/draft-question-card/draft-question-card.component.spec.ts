import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GenericButton, GenericConfirmModal, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { DraftQuestion } from '../../data-access/question-generator.models';
import { DraftQuestionAction, DraftQuestionCardComponent } from './draft-question-card.component';

const question = (overrides: Partial<DraftQuestion> = {}): DraftQuestion => ({
  id: 'q-1',
  position: 2,
  type: 'MULTIPLE_CHOICE',
  difficulty: 'MEDIUM',
  statement: '¿Qué política sigue una pila?',
  options: ['FIFO', 'LIFO', 'Aleatoria', 'Por prioridad'],
  correctOptionIndex: 1,
  reviewStatus: 'PENDING',
  regenerationsUsed: 0,
  regenerationsLeft: 3,
  source: {
    documentId: 'doc-1',
    documentName: 'Apuntes.pdf',
    pageNumber: 4,
    text: 'Una pila sigue la política LIFO',
  },
  ...overrides,
});

describe('DraftQuestionCardComponent status strip', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [DraftQuestionCardComponent],
    });
  });

  it.each(['PENDING', 'APPROVED', 'DISCARDED'] as const)(
    'exposes the %s review status to the styles',
    status => {
      const fixture = TestBed.createComponent(DraftQuestionCardComponent);
      fixture.componentRef.setInput('question', question({ reviewStatus: status }));
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement)
          .querySelector('article')
          ?.getAttribute('data-status'),
      ).toBe(status);
    },
  );

  it('keeps the status as a text label, not only as a color', () => {
    const fixture = TestBed.createComponent(DraftQuestionCardComponent);
    fixture.componentRef.setInput('question', question({ reviewStatus: 'APPROVED' }));
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-badge')?.textContent,
    ).toMatch(/\S/);
  });
});

describe('DraftQuestionCardComponent (HU86)', () => {
  let fixture: ComponentFixture<DraftQuestionCardComponent>;
  let actions: DraftQuestionAction[];

  const render = (value: DraftQuestion, editable = true): void => {
    fixture = TestBed.createComponent(DraftQuestionCardComponent);
    fixture.componentRef.setInput('question', value);
    fixture.componentRef.setInput('editable', editable);
    actions = [];
    fixture.componentInstance.action.subscribe(action => actions.push(action));
    fixture.detectChanges();
  };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const button = (label: string): GenericButton | undefined =>
    fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(element => (element.nativeElement as HTMLElement).textContent?.includes(label))
      ?.componentInstance as GenericButton | undefined;

  const click = (label: string): void => {
    const element = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(candidate => (candidate.nativeElement as HTMLElement).textContent?.includes(label));
    (element?.nativeElement as HTMLElement).dispatchEvent(new Event('click'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [DraftQuestionCardComponent],
    });
  });

  it('CA1 - shows the statement, the marked answer, the difficulty and the source page', () => {
    render(question());

    expect(text()).toContain('Pregunta 2');
    expect(text()).toContain('Media');
    expect(text()).toContain('LIFO');
    expect(text()).toContain('(correcta)');
    expect(text()).toContain('Apuntes.pdf, página 4');
    expect(text()).toContain('Pendiente');
  });

  it('CA8 - shows a fragment with HTML as literal text', () => {
    render(question({ statement: '<img src=x onerror=alert(1)> ¿Qué es?' }));

    expect((fixture.nativeElement as HTMLElement).querySelector('img')).toBeNull();
    expect(text()).toContain('<img src=x onerror=alert(1)>');
  });

  it('CA7 - a question that could not be generated cannot be approved', () => {
    render(question({ generationFailed: true, failureReasons: ['sin material'] }));

    expect(button('Aprobar')?.disabled()).toBe(true);
    expect(text()).toContain('No se pudo generar esta pregunta');
    expect(button('Editar')).toBeUndefined();
  });

  it('CA3 - without regenerations left, "Regenerar" is disabled and says why', () => {
    render(question({ regenerationsUsed: 3, regenerationsLeft: 0 }));

    expect(button('Regenerar')?.disabled()).toBe(true);
    expect(text()).toContain('Ya se usaron las 3 regeneraciones');
  });

  const confirmModal = (): GenericConfirmModal =>
    fixture.debugElement.query(By.directive(GenericConfirmModal))
      .componentInstance as GenericConfirmModal;

  it('emits the review actions', () => {
    render(question());

    click('Aprobar');
    click('Descartar');
    confirmModal().confirm();

    expect(actions).toEqual([
      { kind: 'review', status: 'APPROVED' },
      { kind: 'review', status: 'DISCARDED' },
    ]);
  });

  it('asks before discarding, as a destructive action', () => {
    render(question());

    click('Descartar');

    expect(actions).toEqual([]);
    expect(confirmModal().open()).toBe(true);
    expect(confirmModal().destructive()).toBe(true);
    expect(confirmModal().title()).toBe('¿Descartar la pregunta 2?');
  });

  it('keeps the question as it was when the discard is cancelled', () => {
    render(question());

    click('Descartar');
    confirmModal().cancel();
    fixture.detectChanges();

    expect(actions).toEqual([]);
    expect(confirmModal().open()).toBe(false);
  });

  it('does not save an invalid edition and says what to fix', () => {
    render(question({ type: 'SHORT_ANSWER', options: undefined, expectedAnswer: 'pila' }));
    click('Editar');

    const answer = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput)
      .find(input => input.label().startsWith('Respuesta esperada'))!;
    answer.value.set('dos palabras');
    fixture.detectChanges();
    click('Guardar cambios');

    expect(actions).toEqual([]);
    expect(text()).toContain('una sola palabra');
  });

  it('emits a valid edition', () => {
    render(
      question({
        type: 'OPEN_ANSWER',
        options: undefined,
        expectedAnswer: 'Una estructura LIFO de datos.',
      }),
    );
    click('Editar');

    const statement = fixture.debugElement.query(By.directive(GenericTextarea))
      .componentInstance as GenericTextarea;
    statement.value.set('Explicá qué es una pila y para qué sirve.');
    fixture.detectChanges();
    click('Guardar cambios');

    expect(actions).toEqual([
      {
        kind: 'edit',
        edit: {
          statement: 'Explicá qué es una pila y para qué sirve.',
          expectedAnswer: 'Una estructura LIFO de datos.',
        },
      },
    ]);
  });

  it('CA6 - an approved version is read-only', () => {
    render(question({ reviewStatus: 'APPROVED' }), false);

    expect(button('Descartar')).toBeUndefined();
    expect(button('Editar')).toBeUndefined();
  });
});
