import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { SqlAnswerKeyDraft, emptySqlAnswerKey } from '../../data-access/sql-answer-key';
import { SqlKeyEditorComponent } from './sql-key-editor.component';

describe('SqlKeyEditorComponent', () => {
  let fixture: ComponentFixture<SqlKeyEditorComponent>;
  let emitted: SqlAnswerKeyDraft[];

  const setKey = (key: SqlAnswerKeyDraft): void => {
    fixture.componentRef.setInput('keyDraft', key);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(SqlKeyEditorComponent);
    emitted = [];
    fixture.componentInstance.keyChange.subscribe(key => emitted.push(key));
    setKey(emptySqlAnswerKey());
  });

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('asks for the verification query only for data and definition exercises', () => {
    expect(text()).not.toContain('Consulta de verificación');
    setKey({ ...emptySqlAnswerKey(), kind: 'DML' });
    expect(text()).toContain('Consulta de verificación');
  });

  it('adds hidden datasets up to the limit and never removes the visible one', () => {
    const editor = fixture.componentInstance;
    editor.addDataset();
    expect(emitted.at(-1)?.datasets.map(dataset => dataset.id)).toEqual(['visible', 'hidden-1']);
    setKey(emitted.at(-1)!);
    editor.removeDataset(0);
    expect(emitted.length).toBe(1);
    editor.removeDataset(1);
    expect(emitted.at(-1)?.datasets.map(dataset => dataset.id)).toEqual(['visible']);
  });

  it('ignores a select value that is not a kind', () => {
    const editor = fixture.componentInstance;
    editor.setKind('JOIN');
    expect(emitted.length).toBe(0);
    editor.setKind('DDL');
    expect(emitted.at(-1)?.kind).toBe('DDL');
  });

  it('emits the typed fields', () => {
    const editor = fixture.componentInstance;
    editor.patch({ schema: 'CREATE TABLE a (id INT);' });
    editor.patchDataset(0, { seed: 'INSERT INTO a VALUES (1);' });
    expect(emitted[0].schema).toBe('CREATE TABLE a (id INT);');
    expect(emitted[1].datasets[0].seed).toBe('INSERT INTO a VALUES (1);');
  });
});
