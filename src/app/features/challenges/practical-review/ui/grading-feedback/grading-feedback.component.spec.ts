import { SystemSettingsService } from '../../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingFeedbackView, ReviewError } from '../../data-access/code-review.models';
import { GradingFeedbackComponent } from './grading-feedback.component';

const published: GradingFeedbackView['published'] = {
  feedbackId: 'f1',
  grade: 85.5,
  origin: 'AUTOMATIC',
  teacherModified: false,
  revision: 1,
  publishedAt: '2026-10-20T12:00:00Z',
  content: {
    summary: 'Buen trabajo en general.',
    criteria: [{ criterionId: 'code_quality', feedback: 'Mejorar los nombres.' }],
    comments: [
      {
        commentId: 'g1',
        criterionId: 'code_quality',
        path: 'src/Calculator.java',
        startLine: 10,
        endLine: 12,
        body: 'Extraé la constante repetida.',
      },
    ],
  },
};

const draft: GradingFeedbackView['draft'] = {
  feedbackId: 'f1',
  baseRevision: 1,
  content: {
    summary: 'Borrador: buen trabajo.',
    criteria: [{ criterionId: 'code_quality', feedback: 'Borrador: mejorar nombres.' }],
    comments: [
      {
        commentId: 'g1',
        criterionId: 'code_quality',
        path: 'src/Calculator.java',
        startLine: 10,
        endLine: 12,
        body: 'Borrador: extraé la constante.',
      },
    ],
  },
};

/** The observation the backend adds to the draft for the composer test. */
const added3 = {
  commentId: 'g3',
  criterionId: 'code_quality',
  path: 'src/App.java',
  startLine: 3,
  endLine: 4,
  body: 'Revisá este método.',
};

const withComment = (comment: typeof added3): NonNullable<GradingFeedbackView['draft']> => ({
  ...draft,
  content: { ...draft.content, comments: [...draft.content.comments, comment] },
});

describe('GradingFeedbackComponent', () => {
  let fixture: ComponentFixture<GradingFeedbackComponent>;
  let settings = createSystemSettingsStub();
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (
    view: GradingFeedbackView,
    options: { editable?: boolean; busy?: boolean; error?: ReviewError | null } = {},
  ): void => {
    fixture = TestBed.createComponent(GradingFeedbackComponent);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('criteria', [
      { criterionId: 'code_quality', label: 'Calidad de código' },
    ]);
    fixture.componentRef.setInput('files', [
      { path: 'src/App.java', content: 'line\n'.repeat(320) },
    ]);
    fixture.componentRef.setInput('editable', options.editable ?? false);
    if (options.busy !== undefined) fixture.componentRef.setInput('busy', options.busy);
    if (options.error !== undefined) fixture.componentRef.setInput('error', options.error);
    fixture.detectChanges();
  };

  beforeEach(() => {
    settings = createSystemSettingsStub();
    TestBed.configureTestingModule({
      providers: [{ provide: SystemSettingsService, useValue: settings }, provideSpanishI18n()],
    });
  });

  it('defaults the end line to the start and retains a later end', () => {
    render({ published, draft }, { editable: true });
    fixture.componentInstance.changeStartLine('8');
    expect(fixture.componentInstance.composer().endLine).toBe('8');
    expect(fixture.componentInstance.minimumEndLine()).toBe(8);
    fixture.componentInstance.changeComposer({ endLine: '12' });
    fixture.componentInstance.changeStartLine('10');
    expect(fixture.componentInstance.composer().endLine).toBe('12');
    fixture.componentInstance.changeComposer({ endLine: '9' });
    expect(fixture.componentInstance.composerError('range')).not.toBe('');
  });

  it('limits both lines to the selected file and resets the range on file change', () => {
    render({ published, draft }, { editable: true });
    fixture.componentRef.setInput('files', [
      { path: 'first', content: 'one\ntwo\n' },
      { path: 'second', content: 'one' },
      { path: 'empty', content: '' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.changeFile('first');
    component.changeStartLine('3');
    component.changeComposer({ body: 'Comment' });
    expect(component.selectedLineCount()).toBe(2);
    expect(component.canAddComment()).toBe(false);
    expect(component.composerError('start')).toContain('2');
    component.changeStartLine('1');
    component.changeComposer({ endLine: '3' });
    expect(component.canAddComment()).toBe(false);
    expect(component.composerError('range')).toContain('2');
    component.changeFile('second');
    expect(component.composer().startLine).toBe('');
    expect(component.selectedLineCount()).toBe(1);
    component.changeStartLine('1');
    expect(component.canAddComment()).toBe(true);
    component.changeFile('empty');
    expect(component.selectedLineCount()).toBe(0);
    expect(component.canAddComment()).toBe(false);
  });

  it('offers criteria from the saved draft when rubric labels are unavailable', () => {
    render({ published, draft }, { editable: true });
    fixture.componentRef.setInput('criteria', []);
    fixture.detectChanges();
    expect(fixture.componentInstance.criterionOptions().map(option => option.value)).toEqual([
      '',
      ...draft.content.criteria.map(criterion => criterion.criterionId),
    ]);
  });

  it('updates the publication date and grade when regional settings change', () => {
    render({ published, draft: null });
    expect(fixture.componentInstance.publishedAt()).toBe('20/10/2026 09:00');
    expect(fixture.componentInstance.grade()).toBe('85,5');

    settings.settings.update(current => ({
      ...current,
      timeZone: 'UTC',
      dateTimeFormat: 'yyyy-MM-dd HH:mm',
      numberLocale: 'en-US',
    }));
    fixture.detectChanges();

    expect(fixture.componentInstance.publishedAt()).toBe('2026-10-20 12:00');
    expect(fixture.componentInstance.grade()).toBe('85.5');
    expect(host().textContent).toContain('2026-10-20 12:00');
    expect(host().textContent).toContain('85.5');
  });

  it('shows the published grade, summary, criteria and comments to the student', () => {
    render({ published, draft: null });

    expect(host().textContent).toContain('Devolución automática');
    expect(host().textContent).toContain('Nota del evaluador: 85,5');
    expect(host().textContent).toContain('Buen trabajo en general.');
    expect(host().textContent).toContain('Calidad de código');
    expect(host().textContent).toContain('Mejorar los nombres.');
    expect(host().textContent).toContain('src/Calculator.java:10-12');
    expect(host().textContent).toContain('Extraé la constante repetida.');
    // Read only: no draft controls, no composer, no editor.
    expect(host().textContent).not.toContain('Abrir borrador');
    expect(host().textContent).not.toContain('Editar la devolución');
    expect(host().querySelector('textarea')).toBeNull();
  });

  it('leaves the list of criteria out when the table already carries it', () => {
    fixture = TestBed.createComponent(GradingFeedbackComponent);
    fixture.componentRef.setInput('view', { published, draft: null });
    fixture.componentRef.setInput('criteria', []);
    fixture.componentRef.setInput('showCriteria', false);
    fixture.detectChanges();

    expect(host().textContent).not.toContain('Por criterio');
    expect(host().textContent).not.toContain('Mejorar los nombres.');
    expect(host().textContent).toContain('Buen trabajo en general.');
    expect(host().textContent).toContain('Extraé la constante repetida.');
  });

  it('does not read the fixed summary of a plan publication', () => {
    render({
      published: {
        ...published,
        content: {
          ...published.content,
          summary:
            'Automatic evaluation completed. Consult the original criterion breakdown and required minima.',
        },
      },
      draft: null,
    });

    expect(host().textContent).not.toContain('Automatic evaluation completed');
    expect(host().textContent).not.toContain('Resumen');
    expect(host().textContent).toContain('Extraé la constante repetida.');
  });

  it('marks feedback amended by the teacher', () => {
    render({ published: { ...published, teacherModified: true }, draft: null });

    expect(host().textContent).toContain('Revisada por la cátedra');
  });

  it('falls back to the criterion id when the rubric is unknown', () => {
    fixture = TestBed.createComponent(GradingFeedbackComponent);
    fixture.componentRef.setInput('view', { published, draft: null });
    fixture.componentRef.setInput('criteria', []);
    fixture.detectChanges();

    expect(host().textContent).toContain('code_quality');
  });

  it('shows an honest empty state when nothing was published', () => {
    render({ published: null, draft: null });

    expect(host().textContent).toContain('Todavía no hay una devolución automática publicada');
  });

  it('offers to open the draft to the teacher, without reaching the student', () => {
    const opened = vi.fn();
    render({ published, draft: null }, { editable: true });
    fixture.componentInstance.openDraft.subscribe(opened);

    host().querySelector<HTMLButtonElement>('generic-callout button')?.click();

    expect(opened).toHaveBeenCalledTimes(1);
    expect(host().textContent).toContain('Abrir borrador');
  });

  it('keeps the student publication visible while a draft exists', () => {
    render({ published, draft }, { editable: true });

    expect(host().textContent).toContain('El alumno sigue viendo la última publicación');
    expect(host().textContent).toContain('Borrador sin publicar');
    // The read view follows the draft, so the teacher sees what will be published.
    expect(host().textContent).toContain('Borrador: buen trabajo.');
  });

  it('sends only the changed texts when the teacher saves the draft', () => {
    const saved = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.saveDraft.subscribe(saved);

    fixture.componentInstance.changeSummary('Nuevo resumen');
    fixture.componentInstance.changeCriterion('code_quality', 'Nueva explicación');
    fixture.componentInstance.changeCommentBody('g1', 'Nuevo comentario');
    fixture.detectChanges();

    fixture.componentInstance.requestSave(false);

    expect(saved).toHaveBeenCalledWith({
      edit: {
        summary: 'Nuevo resumen',
        criterionFeedback: { code_quality: 'Nueva explicación' },
        commentBodies: { g1: 'Nuevo comentario' },
      },
      publish: false,
    });
  });

  it('blocks saving and publishing while the summary is blank, and says why', () => {
    const saved = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.saveDraft.subscribe(saved);

    fixture.componentInstance.changeSummary('   ');
    fixture.detectChanges();
    fixture.componentInstance.requestSave(false);
    fixture.componentInstance.requestSave(true);

    expect(fixture.componentInstance.canSave()).toBe(false);
    expect(fixture.componentInstance.canPublish()).toBe(false);
    expect(saved).not.toHaveBeenCalled();
    expect(host().textContent).toContain('Este texto no puede quedar vacío');
  });

  it('does not send the new text of a comment the teacher then removed', () => {
    const saved = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.saveDraft.subscribe(saved);

    fixture.componentInstance.changeCommentBody('g1', 'Texto editado');
    fixture.componentInstance.markRemoved('g1');
    fixture.detectChanges();
    fixture.componentInstance.requestSave(false);

    const sent = saved.mock.calls[0][0] as { edit: { commentBodies?: unknown } };
    expect(sent.edit.commentBodies).toBeUndefined();
  });

  it('publishes after saving, and only with an observation left', () => {
    const saved = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.saveDraft.subscribe(saved);

    fixture.componentInstance.requestSave(true);

    expect(saved).toHaveBeenCalledWith({ edit: {}, publish: true });
  });

  it('does not publish a draft whose observations were all removed', () => {
    const saved = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.saveDraft.subscribe(saved);

    fixture.componentInstance.markRemoved('g1');
    fixture.detectChanges();

    expect(fixture.componentInstance.canPublish()).toBe(false);
    expect(host().textContent).toContain('Se quita al publicar.');

    fixture.componentInstance.undoRemove('g1');
    fixture.detectChanges();
    expect(fixture.componentInstance.canPublish()).toBe(true);
  });

  it('adds an observation with its criterion, file and range', () => {
    const added = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.addComment.subscribe(added);

    fixture.componentInstance.changeComposer({
      criterionId: 'code_quality',
      path: 'src/App.java',
      startLine: '3',
      endLine: '4',
      body: ' Revisá este método. ',
    });
    fixture.componentInstance.submitComment();

    expect(added).toHaveBeenCalledWith({
      criterionId: 'code_quality',
      path: 'src/App.java',
      startLine: 3,
      endLine: 4,
      body: 'Revisá este método.',
    });
    // Kept while the backend validates the range: a rejection must not lose the text.
    expect(fixture.componentInstance.composer().body).toBe(' Revisá este método. ');

    fixture.componentRef.setInput('view', { published, draft: withComment(added3) });
    fixture.detectChanges();

    expect(fixture.componentInstance.composer()).toEqual({
      criterionId: '',
      path: '',
      startLine: '',
      endLine: '',
      body: '',
    });
    expect(fixture.componentInstance.composerError('path')).toBe('');
  });

  it('offers submission files and explains why an empty draft cannot be published', () => {
    render(
      { published, draft: { ...draft, content: { ...draft.content, comments: [] } } },
      { editable: true },
    );
    expect(fixture.componentInstance.fileOptions()[1]).toEqual({
      value: 'src/App.java',
      label: 'src/App.java',
    });
    expect(fixture.componentInstance.canPublish()).toBe(false);
    expect(host().textContent).toContain('Para publicar, agregá al menos una observación');
    fixture.componentInstance.changeComposer({
      path: 'other.java',
      startLine: '1',
      endLine: '1',
      body: 'Comentario',
    });
    expect(fixture.componentInstance.canAddComment()).toBe(false);
  });

  it('keeps the observation when the backend rejects it', () => {
    render({ published, draft }, { editable: true });
    fixture.componentInstance.changeComposer({
      path: 'src/App.java',
      startLine: '300',
      endLine: '301',
      body: 'Fuera de rango.',
    });
    fixture.componentInstance.submitComment();

    // The page re-reads the same draft and passes the error.
    fixture.componentRef.setInput('view', { published, draft: { ...draft } });
    fixture.componentRef.setInput('error', {
      action: 'feedbackComment',
      kind: 'validation',
      fields: ['start_line'],
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.composer().body).toBe('Fuera de rango.');
  });

  it('shows an added observation and lets the teacher publish it', () => {
    const empty = { ...draft, content: { ...draft.content, comments: [] } };
    render({ published, draft: empty }, { editable: true });
    fixture.componentInstance.changeSummary('Escribiendo...');
    expect(fixture.componentInstance.canPublish()).toBe(false);

    fixture.componentRef.setInput('view', {
      published,
      draft: { ...empty, content: { ...empty.content, comments: [added3] } },
    });
    fixture.detectChanges();

    expect(host().textContent).toContain('src/App.java:3-4');
    expect(fixture.componentInstance.canPublish()).toBe(true);
    // The summary still being written survives the new server copy.
    expect(fixture.componentInstance.working().summary).toBe('Escribiendo...');

    fixture.componentInstance.changeCommentBody('g3', 'Editado.');
    expect(fixture.componentInstance.bodyOf('g3', added3.body)).toBe('Editado.');
  });

  it('forgets a removal once the saved draft no longer carries the comment', () => {
    render({ published, draft }, { editable: true });
    fixture.componentInstance.markRemoved('g1');
    expect(fixture.componentInstance.dirty()).toBe(true);

    fixture.componentRef.setInput('view', {
      published,
      draft: { ...draft, content: { ...draft.content, comments: [] } },
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.removed()).toEqual([]);
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('rejects an observation without a file, a range or a body', () => {
    const added = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.addComment.subscribe(added);

    expect(fixture.componentInstance.canAddComment()).toBe(false);
    fixture.componentInstance.submitComment();
    fixture.detectChanges();

    expect(added).not.toHaveBeenCalled();
    expect(fixture.componentInstance.composerError('path')).toContain('Indicá el archivo');
    expect(fixture.componentInstance.composerError('body')).toContain('Escribí el comentario');
  });

  it('rejects an end line before the start line', () => {
    render({ published, draft }, { editable: true });

    fixture.componentInstance.changeComposer({ startLine: '10', endLine: '4' });
    fixture.componentInstance.submitComment();
    fixture.detectChanges();

    expect(fixture.componentInstance.composerError('range')).toContain(
      'mayor o igual a la inicial',
    );
  });

  it('asks for confirmation before discarding the private draft', () => {
    const discarded = vi.fn();
    render({ published, draft }, { editable: true });
    fixture.componentInstance.discardDraft.subscribe(discarded);

    fixture.componentInstance.discardOpen.set(true);
    fixture.detectChanges();
    expect(host().textContent).toContain('Descartar el borrador');

    fixture.componentInstance.confirmDiscard();

    expect(discarded).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.discardOpen()).toBe(false);
  });

  it('shows the failure of a feedback write in plain language', () => {
    render(
      { published, draft },
      {
        editable: true,
        error: { action: 'feedbackPublish', kind: 'conflict', fields: [] },
      },
    );

    expect(host().textContent).toContain('No se pudo publicar');
  });

  it('does not let the teacher save while a write is in flight', () => {
    render({ published, draft }, { editable: true, busy: true });
    fixture.componentInstance.changeSummary('Otro');

    expect(fixture.componentInstance.canSave()).toBe(false);
    expect(fixture.componentInstance.canPublish()).toBe(false);
  });

  it('shows Qué se evalúa, Cómo sumar más puntaje, and language note when present and hides missing ones', () => {
    fixture = TestBed.createComponent(GradingFeedbackComponent);
    fixture.componentRef.setInput('view', {
      published: {
        ...published,
        content: {
          summary: 'Summary.',
          language: 'en',
          criteria: [
            {
              criterionId: 'code_quality',
              feedback: 'Improve naming.',
              scoringGuidance: 'Rename single-letter variables.',
            },
            {
              criterionId: 'legacy_criterion',
              feedback: 'Legacy feedback.',
              scoringGuidance: null,
            },
          ],
          comments: [],
        },
      },
      draft: null,
    });
    fixture.componentRef.setInput('criteria', [
      {
        criterionId: 'code_quality',
        label: 'Calidad de código',
        description: 'Evalúa claridad y nombres.',
      },
      {
        criterionId: 'legacy_criterion',
        label: 'Criterio legado',
        description: null,
      },
    ]);
    fixture.detectChanges();

    const text = host().textContent ?? '';
    expect(text).toContain('Qué se evalúa');
    expect(text).toContain('Evalúa claridad y nombres.');
    expect(text).toContain('Cómo sumar más puntaje');
    expect(text).toContain('Rename single-letter variables.');
    expect(text).toContain('Explicación en inglés');

    const items = host().querySelectorAll('.criterion-item');
    expect(items[1].textContent).not.toContain('Qué se evalúa');
    expect(items[1].textContent).not.toContain('Cómo sumar más puntaje');
    expect(items[1].textContent).toContain('Explicación en inglés');
  });

  it('hides the language note when content language is null or matches the active UI language', () => {
    render({
      published: {
        ...published,
        content: { ...published.content, language: 'es' },
      },
      draft: null,
    });
    expect(host().textContent).not.toContain('Explicación en');

    render({
      published: {
        ...published,
        content: { ...published.content, language: null },
      },
      draft: null,
    });
    expect(host().textContent).not.toContain('Explicación en');
  });
  it('shows one or two strengths and improvements per criterion', () => {
    render({
      published: {
        ...published,
        content: {
          ...published.content,
          criteria: [
            {
              criterionId: 'code_quality',
              feedback: 'Mejorar los nombres.',
              strengths: ['Estructura clara', 'Buen manejo de errores'],
              improvements: ['Renombrá las variables de una letra'],
            },
          ],
        },
      },
      draft: null,
    });

    expect(host().textContent).toContain('Lo que está bien');
    expect(host().textContent).toContain('Estructura clara');
    expect(host().textContent).toContain('Buen manejo de errores');
    expect(host().textContent).toContain('Qué mejorar');
    expect(host().textContent).toContain('Renombrá las variables de una letra');
  });

  it('shows no strengths or improvements block when the publication has none', () => {
    render({ published, draft: null });

    expect(host().textContent).not.toContain('Lo que está bien');
    expect(host().textContent).not.toContain('Qué mejorar');
  });
  it('never shows the AI notes to a student', () => {
    render({ published, draft: null, aiNotes: 'The student pasted a generated solution.' });

    expect(host().textContent).not.toContain('Notas de la IA para el docente');
    expect(host().textContent).not.toContain('The student pasted a generated solution.');
  });

  it('shows the AI notes to the teacher when the page asks for them', () => {
    render({ published, draft: null, aiNotes: 'The student pasted a generated solution.' });
    fixture.componentRef.setInput('showAiNotes', true);
    fixture.detectChanges();

    expect(host().textContent).toContain('Notas de la IA para el docente');
    expect(host().textContent).toContain('The student pasted a generated solution.');
  });

  it('hides the open-draft callout when showOpenDraftPrompt is false while keeping default true', () => {
    render({ published, draft: null }, { editable: true });
    expect(host().textContent).toContain('Abrir borrador');

    fixture.componentRef.setInput('showOpenDraftPrompt', false);
    fixture.detectChanges();
    expect(host().textContent).not.toContain('Abrir borrador');
  });
});
