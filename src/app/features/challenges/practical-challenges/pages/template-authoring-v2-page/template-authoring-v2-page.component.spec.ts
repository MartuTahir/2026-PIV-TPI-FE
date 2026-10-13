import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { vi } from 'vitest';

import { ChallengeAuthoringService } from '../../data-access/challenge-authoring.service';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { MonacoTreeElement, NgxMonacoTreeComponent } from 'ngx-monaco-tree';
import { PRACTICAL_CHALLENGES_ROUTES } from '../../practical-challenges.routes';
import { TemplateAuthoringV2PageComponent } from './template-authoring-v2-page.component';

describe('TemplateAuthoringV2PageComponent', () => {
  const resource = () => ({
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    hasValue: (): boolean => false,
    value: (): unknown => undefined,
    reload: vi.fn(),
  });
  const api = {
    challenge: resource(),
    templateFiles: resource(),
    contentStatus: resource(),
    select: vi.fn(),
    reload: vi.fn(),
    syncTemplate: vi.fn(
      (_files: readonly { path: string; content: string }[], _deleted: readonly string[] = []) =>
        of({ commitSha: 'sha-1', branch: 'main', timestamp: '' }),
    ),
  };
  let fixture: ComponentFixture<TemplateAuthoringV2PageComponent>;

  const render = (files: { path: string; content: string }[]): void => {
    api.challenge.hasValue = (): boolean => true;
    api.challenge.value = (): unknown => ({ ...challenge, id: 'challenge-1', title: 'Suma' });
    api.templateFiles.hasValue = (): boolean => true;
    api.templateFiles.value = (): unknown => files;
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  };
  const challenge = {
    id: 'challenge-1',
    title: 'Suma',
    statement: '',
    difficulty: 'BASIC',
    type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    language: 'JAVA',
    repositoryUrl: '',
    versionCommitSha: '',
  };

  beforeEach(() => {
    api.challenge = resource();
    api.templateFiles = resource();
    api.contentStatus = resource();
    api.syncTemplate.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    TestBed.configureTestingModule({
      imports: [TemplateAuthoringV2PageComponent],
      providers: [{ provide: ChallengeAuthoringService, useValue: api }, provideRouter([])],
    });
  });

  it('renders loading and does not invent files before the response arrives', () => {
    api.templateFiles.isLoading = (): boolean => true;
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cargando archivos');
    expect(host.textContent).not.toContain('Main.java');
  });

  it('adds an isolated guarded sibling route and preserves the legacy authoring route', () => {
    const oldRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'authoring/:challengeId',
    );
    const newRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'authoring-v2/:challengeId',
    );
    expect(oldRoute).toBeDefined();
    expect(newRoute).toBeDefined();
    expect(newRoute?.canMatch?.length).toBe(oldRoute?.canMatch?.length);
    expect(newRoute?.canMatch?.[0]).toBeDefined();
  });

  it('keeps the workspace panes visible in the empty integration-invalid state', () => {
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    render([]);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('plantilla todavía no tiene archivos');
    expect(host.querySelector('.explorer')).not.toBeNull();
    expect(host.querySelector('.editor')).not.toBeNull();
    expect(
      host.querySelector('.editor app-template-file-editor .explorer__empty')?.textContent,
    ).toContain('Agregá un archivo para empezar a editarlo.');
    expect(host.querySelector('monaco-tree .monaco-tree-row')).toBeNull();
  });

  it('renders a fetch error with a retry action', () => {
    api.templateFiles.error = (): unknown => new Error('unavailable');
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudieron cargar los archivos',
    );
    fixture.componentInstance.filesResource.reload();
    expect(api.templateFiles.reload).toHaveBeenCalled();
  });

  it('selects the provided Main.java path or the first sorted file without changing its identity', () => {
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    const files = [
      { path: 'z-last.txt', content: 'z' },
      { path: 'src/test/java/ar/edu/utn/visible/Visible.java', content: 'visible' },
      { path: 'src/main/java/ar/edu/utn/Main.java', content: 'main' },
      { path: 'tests/src/test/java/ar/edu/utn/hidden/Hidden.java', content: 'hidden' },
    ];
    render(files);
    expect(fixture.componentInstance.selectedPath()).toBe('src/main/java/ar/edu/utn/Main.java');
    expect(
      fixture.componentInstance.treeFiles().map((file: WorkspaceFileDto) => file.path),
    ).toEqual(files.map(file => file.path).sort());
    expect(
      fixture.componentInstance.projectTree().map((node: MonacoTreeElement) => node.name),
    ).toEqual(['src', 'z-last.txt']);
    expect(
      fixture.componentInstance.projectTree().map((node: MonacoTreeElement) => node.name),
    ).toContain('z-last.txt');
    expect(fixture.componentInstance.publicFiles()[0].path).toBe(
      'src/test/java/ar/edu/utn/visible/Visible.java',
    );
    expect(fixture.componentInstance.privateFiles()[0].path).toBe(
      'tests/src/test/java/ar/edu/utn/hidden/Hidden.java',
    );
    expect(fixture.componentInstance.publicFiles()[0].path).toBe(files[1].path);

    expect(fixture.componentInstance.projectFiles().map(file => file.path)).toContain('z-last.txt');
  });

  it('keeps file drafts independent, cancel restores baseline, and save submits only server files', () => {
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    const files = [
      { path: 'src/main/java/ar/edu/utn/Main.java', content: 'main' },
      { path: 'tests/src/test/java/ar/edu/utn/hidden/Secret.java', content: 'secret' },
    ];
    render(files);
    fixture.componentInstance.editContent('edited main');
    fixture.componentInstance.selectFile(files[1].path);
    fixture.componentInstance.editContent('edited secret');
    expect(fixture.componentInstance.draftFiles().map(file => file.content)).toEqual([
      'edited main',
      'edited secret',
    ]);
    fixture.componentInstance.cancelChanges();
    expect(fixture.componentInstance.draftFiles()).toEqual(files);
    fixture.componentInstance.selectFile(files[0].path);
    fixture.componentInstance.editContent('saved main');
    fixture.componentInstance.save();
    expect(api.syncTemplate).toHaveBeenCalledWith(
      [
        { path: files[0].path, content: 'saved main' },
        { path: files[1].path, content: 'secret' },
      ],
      [],
    );
  });

  it('provides a named keyboard-operable tree and exposes no mutation affordances', () => {
    fixture = TestBed.createComponent(TemplateAuthoringV2PageComponent);
    render([{ path: 'Main.java', content: 'class Main {}' }]);
    const host = fixture.nativeElement as HTMLElement;
    const tree = host.querySelector('[role="tree"]')!;
    expect(tree.getAttribute('aria-label')).toBe('Archivos de la plantilla');
    expect(tree.getAttribute('tabindex')).toBe('0');
    const fileButton = host.querySelector<HTMLButtonElement>('.project-files button')!;
    fileButton.focus();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedPath()).toBe('Main.java');
    expect(
      host.querySelectorAll(
        '.monaco-tree-icons .codicon-new-file, .monaco-tree-icons .codicon-new-folder',
      ).length,
    ).toBe(2);
    expect(host.querySelector('.tree-wrap .monaco-tree-context-menu')).toBeNull();
    expect(host.querySelector('[role="tree"]')?.getAttribute('ondragstart')).toBeNull();
    const treeComponent = fixture.debugElement.query(By.directive(NgxMonacoTreeComponent))
      .componentInstance as NgxMonacoTreeComponent;
    expect(treeComponent.currentFile()).toBeNull();
    expect(host.querySelectorAll('.project-files button').length).toBe(1);
  });
});
