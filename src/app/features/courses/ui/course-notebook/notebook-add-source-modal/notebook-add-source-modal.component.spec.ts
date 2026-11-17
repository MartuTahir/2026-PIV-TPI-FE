import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { DEFAULT_NOTEBOOK_LIMITS } from '../../../data-access/notebook.models';
import {
  NotebookAddSourceModalComponent,
  NotebookNewFile,
  NotebookNewLink,
} from './notebook-add-source-modal.component';

describe('NotebookAddSourceModalComponent', () => {
  let fixture: ComponentFixture<NotebookAddSourceModalComponent>;
  // The template state is protected: the spec drives it the way the template does.
  let modal: {
    tab: { set(value: 'file' | 'link'): void };
    file: { set(value: File | null): void };
    url: { set(value: string): void };
    name: { set(value: string): void };
    canSubmit(): boolean;
    fileProblem(): string | null;
    submit(): void;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NotebookAddSourceModalComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(NotebookAddSourceModalComponent);
    fixture.componentRef.setInput('limits', DEFAULT_NOTEBOOK_LIMITS);
    fixture.componentRef.setInput('ownCount', 0);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    modal = fixture.componentInstance as unknown as typeof modal;
  });

  it('stops a file that is too large or of another type before sending', () => {
    modal.file.set(new File(['x'], 'tabla.exe'));
    expect(modal.fileProblem()).toBe('notAccepted');
    expect(modal.canSubmit()).toBe(false);

    const big = new File(['x'], 'grande.pdf');
    Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 });
    modal.file.set(big);
    expect(modal.fileProblem()).toBe('tooLarge');
    expect(modal.canSubmit()).toBe(false);
  });

  it('sends a valid file with its name', () => {
    const sent: NotebookNewFile[] = [];
    fixture.componentInstance.addFile.subscribe(request => sent.push(request));
    const file = new File(['hola'], 'apunte.pdf');
    modal.file.set(file);
    modal.name.set('  Apunte 1 ');
    modal.submit();
    expect(sent).toEqual([{ file, name: 'Apunte 1', labelIds: [] }]);
  });

  it('only sends a link that is an http(s) address', () => {
    const sent: NotebookNewLink[] = [];
    fixture.componentInstance.addLink.subscribe(request => sent.push(request));
    modal.tab.set('link');
    modal.url.set('youtu.be/abc');
    expect(modal.canSubmit()).toBe(false);
    modal.url.set(' https://youtu.be/abc ');
    expect(modal.canSubmit()).toBe(true);
    modal.submit();
    expect(sent).toEqual([{ url: 'https://youtu.be/abc', name: '', labelIds: [] }]);
  });

  it('cannot add past the limit of own sources', () => {
    fixture.componentRef.setInput('ownCount', DEFAULT_NOTEBOOK_LIMITS.maxOwnSources);
    fixture.detectChanges();
    modal.file.set(new File(['hola'], 'apunte.pdf'));
    expect(modal.canSubmit()).toBe(false);
  });
});
