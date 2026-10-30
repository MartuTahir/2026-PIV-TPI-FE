import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CONTENT_FILE_ACCEPT } from '../../data-access/course-content.models';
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

  it('hands a GitHub repository to the board that chooses what students see', () => {
    let requested = 0;
    const emitted: unknown[] = [];
    fixture.componentInstance.repositoryRequested.subscribe(() => requested++);
    fixture.componentInstance.externalSubmitted.subscribe(value => emitted.push(value));

    fixture.componentInstance.setSelectedType('GITHUB_REPO');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('repositorio de GitHub');
    expect(host.querySelector('input[type="url"]')).toBeNull();
    host.querySelector<HTMLButtonElement>('.publish-panel generic-button button')?.click();
    fixture.componentInstance.submitExternal();

    expect(requested).toBe(1);
    expect(emitted).toEqual([]);
  });

  it('publishes a link with its title and address', () => {
    const emitted: unknown[] = [];
    fixture.componentInstance.externalSubmitted.subscribe(value => emitted.push(value));

    fixture.componentInstance.setSelectedType('LINK');
    fixture.componentInstance.title.set('Guía');
    fixture.componentInstance.externalUrl.set('https://example.com');
    fixture.componentInstance.submitExternal();

    expect(emitted).toEqual([{ type: 'LINK', title: 'Guía', externalUrl: 'https://example.com' }]);
  });

  it('displays the dropzone when file resource is selected and accepts dropped files', () => {
    const host = fixture.nativeElement as HTMLElement;
    const dropzone = host.querySelector('.dropzone');
    expect(dropzone).not.toBeNull();

    const importButton = host.querySelector('generic-import-button');
    expect(importButton).not.toBeNull();
    expect(importButton?.querySelector('input[type="file"]')?.getAttribute('accept')).toBe(
      CONTENT_FILE_ACCEPT,
    );
    expect(CONTENT_FILE_ACCEPT).toContain('.md,.markdown');

    const file = new File(['content'], 'document.pdf', { type: 'application/pdf' });
    const dropEvent = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      dataTransfer: { files: [file] },
    } as unknown as DragEvent;
    fixture.componentInstance.onDrop(dropEvent);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedFiles()).toEqual([file]);
    expect(host.querySelector('.selected-file')?.textContent).toContain('document.pdf');
  });

  it('emits the selected file as chosen', () => {
    const emitted: File[] = [];
    fixture.componentInstance.fileSelected.subscribe(file => emitted.push(file));

    const selected = new File(['# title'], 'notes.md', { type: '' });
    fixture.componentInstance.selectFiles([selected]);
    fixture.componentInstance.submitFile();

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toBe(selected);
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

  it('rejects invalid dropped file and displays validation error', () => {
    const invalidFile = new File(['binary'], 'virus.exe', { type: 'application/x-msdownload' });
    const dropEvent = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      dataTransfer: { files: [invalidFile] },
    } as unknown as DragEvent;
    fixture.componentInstance.onDrop(dropEvent);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedFiles()).toEqual([]);
    expect(fixture.componentInstance.validationError()).toBeTruthy();
  });
});
