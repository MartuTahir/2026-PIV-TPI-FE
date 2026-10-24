import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SectionResourcesEditorComponent } from './section-resources-editor.component';

describe('SectionResourcesEditorComponent', () => {
  let fixture: ComponentFixture<SectionResourcesEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [SectionResourcesEditorComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionResourcesEditorComponent);
    fixture.detectChanges();
  });

  it('opens the generic modal from the choose-file button', () => {
    const host = fixture.nativeElement as HTMLElement;
    const chooseFileButton = host.querySelector<HTMLButtonElement>(
      '.publish-panel generic-button button',
    );
    expect(chooseFileButton).not.toBeNull();

    chooseFileButton?.click();
    fixture.detectChanges();

    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    const importButton = host.querySelector('generic-import-button');
    expect(importButton).not.toBeNull();
    expect(importButton?.getAttribute('accept')).toContain('.md,.markdown');
    expect(host.querySelector('generic-button[footer]')).not.toBeNull();
  });

  it('forces text/markdown MIME when submitting a .md or .markdown file with empty or generic MIME', () => {
    const emitted: File[] = [];
    fixture.componentInstance.fileSelected.subscribe(file => emitted.push(file));

    // .md with empty MIME
    fixture.componentInstance.selectFiles([new File(['# title'], 'notes.md', { type: '' })]);
    fixture.componentInstance.submitFile();

    expect(emitted.length).toBe(1);
    expect(emitted[0].type).toBe('text/markdown');
    expect(emitted[0].name).toBe('notes.md');

    // .markdown with octet-stream
    fixture.componentInstance.selectFiles([
      new File(['# title'], 'notes.markdown', { type: 'application/octet-stream' }),
    ]);
    fixture.componentInstance.submitFile();

    expect(emitted.length).toBe(2);
    expect(emitted[1].type).toBe('text/markdown');
    expect(emitted[1].name).toBe('notes.markdown');

    // .pdf keeps application/pdf
    fixture.componentInstance.selectFiles([
      new File(['%PDF'], 'guide.pdf', { type: 'application/pdf' }),
    ]);
    fixture.componentInstance.submitFile();

    expect(emitted.length).toBe(3);
    expect(emitted[2].type).toBe('application/pdf');
  });

  it('keeps the selected file local until the user confirms publication', () => {
    const selected = new File(['content'], 'guide.pdf', { type: 'application/pdf' });
    const emitted: File[] = [];
    fixture.componentInstance.fileSelected.subscribe(file => emitted.push(file));

    fixture.componentInstance.selectFiles([selected]);

    expect(fixture.componentInstance.selectedFiles()).toEqual([selected]);
    expect(emitted).toEqual([]);
  });

  it('offers «Código HTML» as a type of resource, which opens the HTML page editor', () => {
    const component = fixture.componentInstance;
    expect(component.resourceTypeOptions().map(option => option.label)).toContain('Código HTML');
    let requested = 0;
    component.htmlPageRequested.subscribe(() => requested++);

    component.setSelectedType('HTML_PAGE');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Los alumnos ven la página, nunca el código.');
    host.querySelector<HTMLButtonElement>('.publish-panel generic-button button')?.click();

    expect(requested).toBe(1);
  });

  it('names a published HTML page as such, not as a file', () => {
    fixture.componentRef.setInput('contents', [
      {
        id: 'k1',
        courseCohortId: 'c1',
        courseSectionId: 's1',
        type: 'FILE',
        title: 'Bienvenida',
        externalUrl: null,
        fileName: 'bienvenida.html',
        contentType: 'text/html',
        size: 10,
        status: 'READY',
        createdDatetime: '2026-01-01T00:00:00Z',
      },
    ]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Código HTML · READY');
  });
});
