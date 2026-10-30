import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import monaco from './monaco-setup';

import { MonacoDiffEditorComponent } from './monaco-diff-editor.component';

const modelStub = {
  getValue: (): string => '',
  setValue: vi.fn(),
  dispose: vi.fn(),
};
const editorStub = { setModel: vi.fn(), dispose: vi.fn() };

describe('MonacoDiffEditorComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    modelStub.setValue.mockClear();
    modelStub.dispose.mockClear();
    editorStub.setModel.mockClear();
    editorStub.dispose.mockClear();
    vi.spyOn(monaco.editor, 'createModel').mockReturnValue(
      modelStub as unknown as ReturnType<typeof monaco.editor.createModel>,
    );
    vi.spyOn(monaco.editor, 'createDiffEditor').mockReturnValue(
      editorStub as unknown as ReturnType<typeof monaco.editor.createDiffEditor>,
    );
    vi.spyOn(monaco.editor, 'setModelLanguage').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.removeAttribute('data-theme');
  });

  it('creates a read-only diff editor over the original and modified content', () => {
    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.componentRef.setInput('original', 'old');
    fixture.componentRef.setInput('modified', 'new');
    fixture.detectChanges();

    expect(monaco.editor.createModel).toHaveBeenCalledTimes(2);
    expect(vi.mocked(monaco.editor.createModel).mock.calls[0]).toEqual(['old', 'plaintext']);
    expect(editorStub.setModel).toHaveBeenCalledTimes(1);

    const options = vi.mocked(monaco.editor.createDiffEditor).mock.calls[0]?.[1];
    expect(options?.readOnly).toBe(true);
    expect(options?.originalEditable).toBe(false);
  });

  it('pushes new content into the existing models', () => {
    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.detectChanges();
    modelStub.setValue.mockClear();

    fixture.componentRef.setInput('original', 'a');
    fixture.componentRef.setInput('modified', 'b');
    fixture.detectChanges();

    expect(modelStub.setValue).toHaveBeenCalledWith('a');
    expect(modelStub.setValue).toHaveBeenCalledWith('b');
  });

  it('switches the model language when the language input changes', () => {
    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.detectChanges();
    vi.mocked(monaco.editor.setModelLanguage).mockClear();

    fixture.componentRef.setInput('language', 'java');
    fixture.detectChanges();

    expect(monaco.editor.setModelLanguage).toHaveBeenCalled();
    expect(vi.mocked(monaco.editor.setModelLanguage).mock.calls.at(-1)?.[1]).toBe('java');
  });

  it('resolves the editor theme from the app data-theme attribute', () => {
    document.documentElement.setAttribute('data-theme', 'dark');

    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.detectChanges();

    const options = vi.mocked(monaco.editor.createDiffEditor).mock.calls[0]?.[1];
    expect(options?.theme).toBe('vs-dark');
  });

  it('disposes the editor and both models on destroy', () => {
    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.detectChanges();

    fixture.destroy();

    expect(editorStub.dispose).toHaveBeenCalledTimes(1);
    expect(modelStub.dispose).toHaveBeenCalledTimes(2);
  });

  it('shows a fallback message when Monaco cannot initialize', () => {
    vi.spyOn(monaco.editor, 'createDiffEditor').mockImplementation(() => {
      throw new Error('no monaco');
    });

    const fixture = TestBed.createComponent(MonacoDiffEditorComponent);
    fixture.detectChanges();
    fixture.detectChanges();

    const fallback = (fixture.nativeElement as HTMLElement).querySelector('.monaco-diff__fallback');
    expect(fallback).not.toBeNull();
    expect(fallback?.textContent?.trim()).toBe('No se pudo cargar el comparador de cambios.');
  });
});
