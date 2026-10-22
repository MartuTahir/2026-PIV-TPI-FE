import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { AnswerKeyDraft, emptyAnswerKey } from '../../data-access/inline-answer-key';
import { ChallengeType } from '../../data-access/practical-challenges.models';

import { InlineKeyEditorComponent } from './inline-key-editor.component';

describe('InlineKeyEditorComponent', () => {
  let fixture: ComponentFixture<InlineKeyEditorComponent>;
  let emitted: AnswerKeyDraft[];

  const render = (source: string, key: AnswerKeyDraft): void => {
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('keyDraft', key);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InlineKeyEditorComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(InlineKeyEditorComponent);
    emitted = [];
    fixture.componentInstance.keyChange.subscribe(key => emitted.push(key));
  });

  it('marks a bug on the code editor itself, picking its first and last line numbers', () => {
    render('a\nb\nc\nd\n', emptyAnswerKey(ChallengeType.BugHunting));

    expect(textOf(fixture)).toContain('Marcá al menos un bug.');
    expect(elementOf(fixture).querySelector('app-code-line-picker')).toBeNull();
    fixture.componentInstance.pickLine(2);
    expect(fixture.componentInstance.pendingStart()).toBe(2);
    fixture.componentInstance.pickLine(3);

    expect(fixture.componentInstance.pendingStart()).toBeNull();
    expect(emitted.at(-1)?.bugs).toEqual([
      { id: 'bug-1', lines: { from: 2, to: 3 }, description: '' },
    ]);
  });

  it('marks the selected lines as a bug and tags them in the code editor', () => {
    const source = 'a\nb\nc\nd\n';
    const key = {
      ...emptyAnswerKey(ChallengeType.BugHunting),
      bugs: [{ id: 'bug-1', lines: { from: 1, to: 1 }, description: '' }],
    };
    render(source, key);

    expect(fixture.componentInstance.bugMarks()).toEqual([{ from: 1, to: 1, label: 'Bug 1' }]);
    expect(fixture.componentInstance.canActOnSelection({ text: '', start: 2, end: 2 })).toBe(false);
    // From the middle of line 3 to the start of line 4: line 4 is not taken.
    fixture.componentInstance.onSelectionAction({ text: 'c\n', start: 4, end: 6 });

    expect(emitted.at(-1)?.bugs.map(bug => bug.lines)).toEqual([
      { from: 1, to: 1 },
      { from: 3, to: 3 },
    ]);
  });

  it('follows the bugs an edit of the code moved', () => {
    const key = {
      ...emptyAnswerKey(ChallengeType.BugHunting),
      bugs: [{ id: 'bug-1', lines: { from: 2, to: 3 }, description: 'Off by one' }],
    };
    render('a\nb\nc\n', key);

    fixture.componentInstance.moveBugs([{ from: 4, to: 5 }]);
    expect(emitted.at(-1)?.bugs).toEqual([
      { id: 'bug-1', lines: { from: 4, to: 5 }, description: 'Off by one' },
    ]);
    fixture.componentInstance.moveBugs([]);
    expect(emitted).toHaveLength(1);
  });

  it('describes and removes bugs, renumbering them', () => {
    const key = {
      ...emptyAnswerKey(ChallengeType.BugHunting),
      bugs: [
        { id: 'bug-1', lines: { from: 1, to: 1 }, description: '' },
        { id: 'bug-2', lines: { from: 3, to: 3 }, description: '' },
      ],
    };
    render('a\nb\nc\n', key);

    fixture.componentInstance.describeBug(1, 'Off by one');
    expect(emitted.at(-1)?.bugs[1].description).toBe('Off by one');
    fixture.componentInstance.removeBug(0);
    expect(emitted.at(-1)?.bugs).toEqual([
      { id: 'bug-1', lines: { from: 3, to: 3 }, description: '' },
    ]);
  });

  it('edits the options of a blank and keeps the correct one in sync', () => {
    const key = {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'cond', options: ['i < n', 'i <= n'], correct: 'i < n', accepted: [] }],
    };
    render('if (/*@blank id=cond@*/) {}', key);

    expect(textOf(fixture)).toContain('Hueco 1');
    fixture.componentInstance.setOption(0, 0, 'i<n');
    expect(emitted.at(-1)?.blanks[0]).toEqual({
      id: 'cond',
      options: ['i<n', 'i <= n'],
      correct: 'i<n',
      accepted: [],
    });
    fixture.componentInstance.addOption(0);
    expect(emitted.at(-1)?.blanks[0].options).toEqual(['i < n', 'i <= n', '']);
    fixture.componentInstance.removeOption(0, 0);
    expect(emitted.at(-1)?.blanks[0]).toEqual({
      id: 'cond',
      options: ['i <= n'],
      correct: '',
      accepted: [],
    });
    fixture.componentInstance.setScoringMode('PROPORTIONAL');
    expect(emitted.at(-1)?.scoringMode).toBe('PROPORTIONAL');
    fixture.componentInstance.setScoringMode('SOMETHING');
    expect(emitted.at(-1)?.scoringMode).toBe('PROPORTIONAL');
  });

  it('switches every blank to a written answer and edits its accepted answers', () => {
    const key = {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'cond', options: ['i <= n', ''], correct: 'i < n', accepted: [] }],
    };
    render('if (/*@blank id=cond@*/) {}', key);

    fixture.componentInstance.setAnswerMode('FREE_TEXT');
    expect(emitted.at(-1)?.answerMode).toBe('FREE_TEXT');
    render('if (/*@blank id=cond@*/) {}', { ...key, answerMode: 'FREE_TEXT' });
    expect(textOf(fixture)).toContain('Respuesta correcta');
    expect(textOf(fixture)).toContain('i<n vale como i < n');

    fixture.componentInstance.setExpected(0, 'i<n');
    expect(emitted.at(-1)?.blanks[0].correct).toBe('i<n');
    fixture.componentInstance.addAccepted(0);
    expect(emitted.at(-1)?.blanks[0].accepted).toEqual(['']);
    render('x', {
      ...key,
      answerMode: 'FREE_TEXT',
      blanks: [{ ...key.blanks[0], accepted: ['a'] }],
    });
    fixture.componentInstance.setAccepted(0, 0, 'n > i');
    expect(emitted.at(-1)?.blanks[0].accepted).toEqual(['n > i']);
    fixture.componentInstance.removeAccepted(0, 0);
    expect(emitted.at(-1)?.blanks[0].accepted).toEqual([]);

    fixture.componentInstance.setAnswerMode('OPTIONS');
    expect(emitted.at(-1)?.blanks[0].options).toEqual(['i < n', 'i <= n', '']);
    fixture.componentInstance.setAnswerMode('BOTH');
    expect(emitted.at(-1)?.answerMode).toBe('OPTIONS');
  });

  it('marks a selected fragment as a blank whose text is the correct option', () => {
    const source = 'while ( i < n ) { i++; }';
    render(source, emptyAnswerKey(ChallengeType.CodeCompletion));
    const sources: string[] = [];
    fixture.componentInstance.sourceChange.subscribe(next => sources.push(next));
    const start = source.indexOf(' i < n ');

    fixture.componentInstance.markBlank({ text: ' i < n ', start, end: start + 7 });

    expect(emitted.at(-1)?.blanks).toEqual([
      { id: 'blank-1', options: ['i < n', ''], correct: 'i < n', accepted: [] },
    ]);
    expect(sources.at(-1)).toBe('while ( /*@blank id=blank-1@*/ ) { i++; }');
  });

  it('does not mark a selection that spans lines or touches another blank', () => {
    const source = 'a(/*@blank id=blank-1@*/);\nb();';
    render(source, emptyAnswerKey(ChallengeType.CodeCompletion));

    expect(fixture.componentInstance.canMarkBlank({ text: '', start: 0, end: source.length })).toBe(
      false,
    );
    fixture.componentInstance.markBlank({ text: 'a(/*@', start: 0, end: 5 });

    expect(emitted).toEqual([]);
  });

  it('removes a blank and puts its correct answer back in the code', () => {
    const key = {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'blank-1', options: ['i < n', 'i <= n'], correct: 'i < n', accepted: [] }],
    };
    render('if (/*@blank id=blank-1@*/) {}', key);
    const sources: string[] = [];
    fixture.componentInstance.sourceChange.subscribe(next => sources.push(next));

    const trash = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.blank-remove',
    );
    expect(trash?.getAttribute('aria-label')).toBe('Quitar el hueco 1');
    fixture.componentInstance.removeBlank(0);

    expect(emitted.at(-1)?.blanks).toEqual([]);
    expect(sources.at(-1)).toBe('if (i < n) {}');
  });

  it('asks before removing a blank with more than one option written', () => {
    render('if (/*@blank id=blank-1@*/) {}', {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'blank-1', options: ['i < n', 'i <= n'], correct: 'i < n', accepted: [] }],
    });
    const page = fixture.componentInstance;

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.blank-remove')
      ?.click();
    fixture.detectChanges();

    expect(page.pendingBlankRemoval()).toBe(0);
    // Nothing is removed until it is confirmed.
    expect(emitted.some(key => key.blanks.length === 0)).toBe(false);
    expect(textOf(fixture)).toContain('¿Quitar el hueco 1?');

    page.confirmRemoveBlank();
    expect(page.pendingBlankRemoval()).toBeNull();
    expect(emitted.at(-1)?.blanks).toEqual([]);
  });

  it('removes a blank right away when at most one option is written', () => {
    render('if (/*@blank id=blank-1@*/) {}', {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'blank-1', options: ['i < n', '  '], correct: 'i < n', accepted: [] }],
    });

    fixture.componentInstance.requestRemoveBlank(0);

    expect(fixture.componentInstance.pendingBlankRemoval()).toBeNull();
    expect(emitted.at(-1)?.blanks).toEqual([]);
  });

  it('names the marked code the correct option and every other one wrong, with no picking', () => {
    render('if (/*@blank id=blank-1@*/) {}', {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [
        { id: 'blank-1', options: ['i < n', 'i <= n', 'i > n'], correct: 'i < n', accepted: [] },
      ],
    });
    const root = fixture.nativeElement as HTMLElement;
    const removable = Array.from(root.querySelectorAll<HTMLButtonElement>('.option button')).map(
      button => button.getAttribute('aria-label'),
    );

    expect(textOf(fixture)).toContain('Correcta');
    expect(textOf(fixture)).toContain('Incorrecta 1');
    expect(textOf(fixture)).toContain('Incorrecta 2');
    expect(root.querySelectorAll('.option input[type=radio]')).toHaveLength(0);
    // Only the wrong options can be removed: the correct one is the code of the blank.
    expect(removable).toEqual(['Quitar Incorrecta 1', 'Quitar Incorrecta 2']);
  });

  it('keeps the correct option linked through spaces and clears it when removed', () => {
    const source = '/*@blank id=x@*/';
    render(source, {
      ...emptyAnswerKey(ChallengeType.CodeCompletion),
      blanks: [{ id: 'x', options: ['a', 'b'], correct: 'a', accepted: [] }],
    });
    for (const value of ['a ', 'a b']) {
      fixture.componentInstance.setOption(0, 0, value);
      render(source, emitted.at(-1)!);
      expect(fixture.componentInstance.keyDraft().blanks[0].correct).toBe(value.trim());
      expect(fixture.componentInstance.problems()).toEqual([]);
    }
    fixture.componentInstance.setOption(0, 1, 'other');
    render(source, emitted.at(-1)!);
    expect(fixture.componentInstance.keyDraft().blanks[0].correct).toBe('a b');
    fixture.componentInstance.setOption(0, 0, 'a b ');
    render(source, emitted.at(-1)!);
    fixture.componentInstance.setAnswerMode('FREE_TEXT');
    render(source, emitted.at(-1)!);
    fixture.componentInstance.setAnswerMode('OPTIONS');
    render(source, emitted.at(-1)!);
    expect(fixture.componentInstance.keyDraft().blanks[0].options).toEqual(['a b ', 'other']);
    fixture.componentInstance.removeOption(0, 0);
    expect(emitted.at(-1)?.blanks[0].correct).toBe('');
  });

  it('preserves every overlapped description when replacing bug ranges', () => {
    render('x\n'.repeat(10), {
      ...emptyAnswerKey(ChallengeType.BugHunting),
      bugs: [
        { id: 'bug-1', lines: { from: 1, to: 1 }, description: 'Keep me' },
        { id: 'bug-2', lines: { from: 5, to: 7 }, description: 'Off by one' },
        { id: 'bug-3', lines: { from: 9, to: 9 }, description: 'Wrong value' },
      ],
    });
    fixture.componentInstance.pickLine(5);
    fixture.componentInstance.pickLine(9);
    expect(emitted.at(-1)?.bugs).toEqual([
      { id: 'bug-1', lines: { from: 1, to: 1 }, description: 'Keep me' },
      { id: 'bug-2', lines: { from: 5, to: 9 }, description: 'Off by one\n\nWrong value' },
    ]);
  });

  it('reports colliding tracked bugs without discarding their descriptions', () => {
    render('a\nb\nc', {
      ...emptyAnswerKey(ChallengeType.BugHunting),
      bugs: [
        { id: 'bug-1', lines: { from: 1, to: 1 }, description: 'First' },
        { id: 'bug-2', lines: { from: 3, to: 3 }, description: 'Second' },
      ],
    });
    fixture.componentInstance.moveBugs([
      { from: 1, to: 1 },
      { from: 1, to: 1 },
    ]);
    render('a', emitted.at(-1)!);
    expect(fixture.componentInstance.problems()).toContain('inlineAuthoring.problems.bugOverlap');
    expect(fixture.componentInstance.keyDraft().bugs.map(bug => bug.description)).toEqual([
      'First',
      'Second',
    ]);
  });
});
