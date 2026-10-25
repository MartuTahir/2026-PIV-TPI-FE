import { ComponentFixture, TestBed } from '@angular/core/testing';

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

  it('opens with a GitHub repository chosen when it comes from the section menu', () => {
    fixture.componentRef.setInput('initialType', 'GITHUB_REPO');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.externalSubmitted.subscribe(value => emitted.push(value));

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.selectedType()).toBe('GITHUB_REPO');
    expect(host.textContent).toContain('repositorio de GitHub');

    fixture.componentInstance.title.set('TP final');
    fixture.componentInstance.externalUrl.set('https://github.com/utn/tp');
    fixture.componentInstance.submitExternal();

    expect(emitted).toEqual([
      { type: 'GITHUB_REPO', title: 'TP final', externalUrl: 'https://github.com/utn/tp' },
    ]);
  });

  it('hands over the token of a private repository once and forgets it', () => {
    fixture.componentRef.setInput('initialType', 'GITHUB_REPO');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.externalSubmitted.subscribe(value => emitted.push(value));

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Token de GitHub (solo para repositorios privados)');
    expect(host.querySelector('input[type="password"]')).not.toBeNull();

    const token = 'github_pat_' + 'a'.repeat(40);
    fixture.componentInstance.title.set('TP privado');
    fixture.componentInstance.externalUrl.set('https://github.com/utn/tp');
    fixture.componentInstance.repositoryToken.set(` ${token} `);
    fixture.componentInstance.submitExternal();

    expect(emitted).toEqual([
      {
        type: 'GITHUB_REPO',
        title: 'TP privado',
        externalUrl: 'https://github.com/utn/tp',
        repositoryToken: token,
      },
    ]);
    expect(fixture.componentInstance.repositoryToken()).toBe('');
  });

  it('never sends a token with a link', () => {
    const emitted: unknown[] = [];
    fixture.componentInstance.externalSubmitted.subscribe(value => emitted.push(value));

    fixture.componentInstance.setSelectedType('LINK');
    fixture.componentInstance.repositoryToken.set('github_pat_' + 'a'.repeat(40));
    fixture.componentInstance.title.set('Guía');
    fixture.componentInstance.externalUrl.set('https://example.com');
    fixture.componentInstance.submitExternal();

    expect(emitted).toEqual([{ type: 'LINK', title: 'Guía', externalUrl: 'https://example.com' }]);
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
    expect(importButton?.querySelector('input[type="file"]')?.getAttribute('accept')).toBe(
      CONTENT_FILE_ACCEPT,
    );
    expect(CONTENT_FILE_ACCEPT).toContain('.md,.markdown');
    expect(host.querySelector('generic-button[footer]')).not.toBeNull();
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
});
