import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { MonacoEditorComponent } from './monaco-editor.component';

import monaco from './monaco-setup';

const mocked = { updateOptions: vi.fn(), setModelLanguage: vi.fn() };

describe('MonacoEditorComponent reactive options', () => {
  beforeEach(() => {
    const model = {
      getValue: (): string => '',
      setValue: vi.fn(),
      onDidChangeContent: (): object => ({ dispose: vi.fn() }),
      dispose: vi.fn(),
    } as unknown as ReturnType<typeof monaco.editor.createModel>;
    const editor = {
      updateOptions: mocked.updateOptions,
      dispose: vi.fn(),
    } as unknown as ReturnType<typeof monaco.editor.create>;
    vi.spyOn(monaco.editor, 'createModel').mockReturnValue(model);
    vi.spyOn(monaco.editor, 'create').mockReturnValue(editor);
    vi.spyOn(monaco.editor, 'setModelLanguage').mockImplementation(mocked.setModelLanguage);
  });
  afterEach(() => vi.restoreAllMocks());
  it('unlocks the existing editor after a file is opened from the read-only empty state', () => {
    const fixture = TestBed.createComponent(MonacoEditorComponent);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    mocked.updateOptions.mockClear();
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    expect(mocked.updateOptions).toHaveBeenCalledWith({ readOnly: false });
  });

  it('changes the model language after initialization when another file is selected', () => {
    const fixture = TestBed.createComponent(MonacoEditorComponent);
    fixture.detectChanges();
    mocked.setModelLanguage.mockClear();
    fixture.componentRef.setInput('language', 'java');
    fixture.detectChanges();
    expect(mocked.setModelLanguage).toHaveBeenCalled();
    expect(mocked.setModelLanguage.mock.calls.at(-1)?.[1]).toBe('java');
  });
});
