import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RepositoryFile, RepositoryFolder } from '../../data-access/repository-browser.models';
import { RepositoryBrowserComponent } from './repository-browser.component';

const FOLDER: RepositoryFolder = {
  path: 'src',
  readmePath: 'src/README.md',
  repository: {
    owner: 'utn',
    name: 'tp',
    ref: 'main',
    commitSha: '0123456789abcdef',
    description: null,
    treeTruncated: false,
  },
  entries: [
    { name: 'app', path: 'src/app', type: 'DIRECTORY', size: null },
    { name: 'main.ts', path: 'src/main.ts', type: 'FILE', size: 2048 },
  ],
};

const TEXT_FILE: RepositoryFile = {
  path: 'src/main.ts',
  size: 2048,
  previewable: true,
  reason: null,
  content: 'console.log("hola");',
  htmlUrl: 'https://github.com/utn/tp/blob/0123456/src/main.ts',
};

describe('RepositoryBrowserComponent', () => {
  let fixture: ComponentFixture<RepositoryBrowserComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [RepositoryBrowserComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(RepositoryBrowserComponent);
    fixture.componentRef.setInput('rootLabel', 'utn/tp');
    fixture.componentRef.setInput('folderPath', 'src');
    fixture.componentRef.setInput('folder', FOLDER);
  });

  function host(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the folder, folders first, with the trail from the root', () => {
    const element = host();

    expect(element.textContent).toContain('utn/tp');
    const rows = Array.from(element.querySelectorAll('generic-list-item')).map(row =>
      row.textContent?.trim(),
    );
    expect(rows[0]).toContain('app');
    expect(rows[0]).toContain('Carpeta');
    expect(rows[1]).toContain('main.ts');
    expect(rows[1]).toContain('2,0 KB');
  });

  it('asks for a folder or a file depending on the row', () => {
    const folders: string[] = [];
    const files: string[] = [];
    fixture.componentInstance.folderRequested.subscribe(path => folders.push(path));
    fixture.componentInstance.fileRequested.subscribe(path => files.push(path));
    const buttons = host().querySelectorAll<HTMLButtonElement>('generic-list-item button');

    buttons[0].click();
    buttons[1].click();

    expect(folders).toEqual(['src/app']);
    expect(files).toEqual(['src/main.ts']);
  });

  it('shows a text file as code, with the way to open it on GitHub', () => {
    fixture.componentRef.setInput('shownPath', 'src/main.ts');
    fixture.componentRef.setInput('file', TEXT_FILE);
    const element = host();

    expect(element.querySelector('generic-code-block')?.textContent).toContain(
      'console.log("hola");',
    );
    expect(element.querySelector('a.github-link')?.getAttribute('href')).toBe(TEXT_FILE.htmlUrl);
    expect(element.textContent).toContain('Abierto · 2,0 KB');
  });

  it('sends a file that cannot be shown to GitHub, saying why', () => {
    fixture.componentRef.setInput('shownPath', 'logo.png');
    fixture.componentRef.setInput('file', {
      ...TEXT_FILE,
      path: 'logo.png',
      previewable: false,
      reason: 'BINARY',
      content: null,
    });
    const element = host();

    expect(element.querySelector('generic-code-block')).toBeNull();
    expect(element.textContent).toContain('Este archivo no es de texto');
    expect(element.querySelector('a.github-link')).not.toBeNull();
  });

  it('asks to choose a file when the folder has no README', () => {
    expect(host().textContent).toContain('Elegí un archivo');
  });

  it('shows the error of a folder with a way to retry', () => {
    fixture.componentRef.setInput('folderError', 'No pudimos comunicarnos con GitHub.');
    let retried = false;
    fixture.componentInstance.folderRetry.subscribe(() => (retried = true));
    const element = host();

    expect(element.textContent).toContain('No pudimos comunicarnos con GitHub.');
    element.querySelector<HTMLButtonElement>('.folder generic-callout button')?.click();
    expect(retried).toBe(true);
  });
});
