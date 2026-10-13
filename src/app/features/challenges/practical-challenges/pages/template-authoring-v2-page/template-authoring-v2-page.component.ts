import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericIconButton,
  GenericInput,
  GenericMenuItem,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  AUTHORING_TEMPLATE_PATHS,
  AuthoringTemplate,
  buildAuthoringTemplate,
  isValidAuthoringPath,
} from '../../data-access/authoring-file-templates';
import { buildAuthoringTree } from '../../data-access/authoring-worktree';
import {
  AuthoringWorktreeComponent,
  WorktreeContext,
} from '../../ui/authoring-worktree/authoring-worktree.component';
import { AuthoringContextMenuComponent } from '../../ui/authoring-context-menu/authoring-context-menu.component';
import { AuthoringOpenFilesComponent } from '../../ui/authoring-open-files/authoring-open-files.component';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { ChallengeAuthoringService } from '../../data-access/challenge-authoring.service';
import { MonacoEditorComponent } from '../../ui/monaco/monaco-editor.component';

const MAIN_SOURCE_PATH = 'src/main/java/ar/edu/utn/Main.java';
const PUBLIC_TESTS_PATH = 'src/test/java/ar/edu/utn/visible/';
const PRIVATE_TESTS_PATH = 'tests/src/test/java/ar/edu/utn/hidden/';

/** Isolated v2 authoring screen. Repository paths remain the identity for every edit and save. */
@Component({
  selector: 'app-template-authoring-v2-page',
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    GenericIconButton,
    GenericInput,
    GenericSelect,
    AuthoringContextMenuComponent,
    AuthoringOpenFilesComponent,
    AuthoringWorktreeComponent,
    TPipe,
    MonacoEditorComponent,
  ],
  template: `
    <div class="ide-shell template-authoring-v2-screen">
      <section id="workspace" class="workspace" [attr.aria-busy]="filesResource.isLoading()">
        <header class="challenge-header">
          <div class="challenge-heading">
            <nav class="breadcrumbs" [attr.aria-label]="'practicalAuthoringV2.breadcrumbs' | t">
              <a routerLink="/challenges">{{ 'practicalAuthoringV2.challenges' | t }}</a>
              <span aria-hidden="true">/</span>
              <span>{{ 'practicalAuthoringV2.authoring' | t }}</span>
            </nav>
            <h1>{{ challengeTitle() }}</h1>
            <p class="challenge-id">{{ challengeId() }}</p>
          </div>
          <div class="challenge-actions">
            <span class="status" [class.status-dirty]="isDirty()">
              <span class="status-dot" aria-hidden="true"></span>
              {{
                saveMessage() ||
                  ((isDirty() ? 'practicalAuthoringV2.unsaved' : 'practicalAuthoringV2.unchanged')
                    | t)
              }}
            </span>
            <generic-button
              variant="ghost"
              size="md"
              [disabled]="!isDirty() || saving()"
              (click)="cancelChanges()"
            >
              {{ 'practicalAuthoringV2.cancel' | t }}
            </generic-button>
            <generic-button
              variant="gold"
              size="md"
              [disabled]="!isDirty() || saving()"
              (click)="save()"
            >
              {{ (saving() ? 'practicalAuthoringV2.saving' : 'practicalAuthoringV2.save') | t }}
            </generic-button>
          </div>
        </header>
        <div class="integration-warning" role="note">
          <i class="codicon codicon-warning" aria-hidden="true"></i>
          <p>
            <strong>{{ 'practicalAuthoringV2.integrationTitle' | t }}</strong>
            {{ 'practicalAuthoringV2.integrationDescription' | t }}
          </p>
        </div>
        @if (filesResource.isLoading()) {
          <section class="state state-loading" aria-live="polite">
            <generic-spinner [label]="'practicalAuthoringV2.loading' | t" />
            <p>{{ 'practicalAuthoringV2.loading' | t }}</p>
          </section>
        } @else if (filesResource.error()) {
          <generic-callout class="state" tone="red" [title]="'practicalAuthoringV2.loadError' | t">
            <p>{{ 'practicalAuthoringV2.loadErrorDescription' | t }}</p>
            <generic-button variant="secondary" size="sm" (click)="filesResource.reload()">
              {{ 'practicalAuthoringV2.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (!filesResource.hasValue()) {
          <section class="state state-loading" aria-live="polite">
            <generic-spinner [label]="'practicalAuthoringV2.loading' | t" />
            <p>{{ 'practicalAuthoringV2.loading' | t }}</p>
          </section>
        } @else if (filesResource.hasValue()) {
          <section class="editor-layout" [attr.aria-label]="'practicalAuthoringV2.workspace' | t">
            <aside
              class="explorer"
              #explorer
              tabindex="0"
              (contextmenu)="openContextMenu($event)"
              (keydown)="onExplorerKeydown($event)"
              [attr.aria-label]="'practicalAuthoringV2.explorer' | t"
            >
              <div class="panel-heading">
                <h2>{{ 'practicalAuthoringV2.explorerTitle' | t }}</h2>
                <div class="explorer-actions">
                  <button
                    genericIconButton
                    size="sm"
                    type="button"
                    [disabled]="saving()"
                    [attr.aria-label]="'practicalAuthoringV2.newFile' | t"
                    [title]="'practicalAuthoringV2.newFile' | t"
                    (click)="beginCreation('file')"
                  >
                    <i class="codicon codicon-new-file" aria-hidden="true"></i>
                  </button>
                  <button
                    genericIconButton
                    size="sm"
                    type="button"
                    [disabled]="saving()"
                    [attr.aria-label]="'practicalAuthoringV2.newFolder' | t"
                    [title]="'practicalAuthoringV2.newFolder' | t"
                    (click)="beginCreation('folder')"
                  >
                    <i class="codicon codicon-new-folder" aria-hidden="true"></i>
                  </button>
                  <button
                    genericIconButton
                    size="sm"
                    type="button"
                    [disabled]="saving()"
                    [attr.aria-label]="'practicalAuthoringV2.fromTemplate' | t"
                    [title]="'practicalAuthoringV2.fromTemplate' | t"
                    (click)="beginCreation('template')"
                  >
                    <i class="codicon codicon-symbol-snippet" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
              <div class="group-heading">
                <i class="codicon codicon-folder" aria-hidden="true"></i>
                {{ 'practicalAuthoringV2.project' | t }}
                <span class="file-count">
                  {{ 'practicalAuthoringV2.fileCount' | t: { count: treeFiles().length } }}
                </span>
              </div>
              @if (draftFiles().length === 0) {
                <p class="group-note" role="status">{{ 'practicalAuthoringV2.noFiles' | t }}</p>
              }
              <div class="tree-wrap">
                @if (creationMode(); as mode) {
                  <form
                    class="creation-form"
                    #creationForm
                    (submit)="createEntry($event)"
                    (keydown.escape)="cancelCreation()"
                  >
                    <p class="group-note">
                      {{
                        'practicalAuthoringV2.createIn'
                          | t: { directory: creationDirectory() ? '/' + creationDirectory() : '/' }
                      }}
                    </p>
                    @if (mode === 'template') {
                      <generic-select
                        [label]="'practicalAuthoringV2.templateLabel' | t"
                        [options]="templateOptions()"
                        [value]="templateKind()"
                        (valueChange)="chooseTemplate($event)"
                      />
                    }
                    <generic-input
                      [label]="
                        (mode === 'folder'
                          ? 'practicalAuthoringV2.folderName'
                          : 'practicalAuthoringV2.fileName'
                        ) | t
                      "
                      [required]="true"
                      [value]="newName()"
                      [error]="creationError()"
                      [hint]="
                        (mode === 'folder'
                          ? 'practicalAuthoringV2.folderHint'
                          : 'practicalAuthoringV2.pathHint'
                        ) | t
                      "
                      (valueChange)="newName.set($event); creationError.set('')"
                    />
                    <div class="creation-actions">
                      <generic-button type="submit" variant="secondary" size="sm">
                        {{ 'practicalAuthoringV2.create' | t }}
                      </generic-button>
                      <generic-button variant="ghost" size="sm" (click)="cancelCreation()">
                        {{ 'practicalAuthoringV2.cancel' | t }}
                      </generic-button>
                    </div>
                  </form>
                }
                <app-authoring-worktree
                  [tree]="worktree()"
                  [selectedPath]="selectedPath()"
                  [theme]="treeTheme()"
                  (selected)="onTreeSelection($event)"
                  (contextRequested)="openTreeContextMenu($event)"
                />
              </div>
            </aside>
            <section class="editor" [attr.aria-label]="'practicalAuthoringV2.codeEditor' | t">
              <app-authoring-open-files
                [files]="openFiles()"
                [selectedPath]="selectedPath()"
                [modifiedPaths]="dirtyPaths()"
                (selected)="selectFile($event)"
                (closed)="closeFile($event)"
              />
              @if (selectedFile(); as file) {
                <div class="pathbar">
                  <i class="codicon codicon-folder" aria-hidden="true"></i>
                  <span>{{ file.path }}</span>
                </div>
              }
              <app-monaco-editor
                class="code-editor"
                [value]="selectedFile()?.content ?? ''"
                [language]="languageForPath(selectedPath() ?? '')"
                [readOnly]="!selectedFile() || saving()"
                (valueChange)="editContent($event)"
              />
            </section>
          </section>
        }
        @if (contextPoint(); as point) {
          <app-authoring-context-menu
            class="context-menu"
            [style.left.px]="point.x"
            [style.top.px]="point.y"
            [items]="creationMenuItems()"
            (picked)="onCreationMenuPick($event)"
            (dismissed)="dismissContextMenu()"
          />
        }
        <p class="sr-status" aria-live="polite">{{ saveMessage() }}</p>
      </section>
    </div>
  `,
  styleUrl: './template-authoring-v2-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateAuthoringV2PageComponent {
  readonly challengeId = input.required<string>();
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly creationForm = viewChild<ElementRef<HTMLElement>>('creationForm');
  private readonly explorer = viewChild<ElementRef<HTMLElement>>('explorer');
  readonly service = inject(ChallengeAuthoringService);
  readonly filesResource = this.service.templateFiles;
  readonly selectedPath = signal<string | null>(null);
  readonly openPaths = signal<string[]>([]);
  readonly selectedFolder = signal('');
  readonly creationDirectory = signal('');
  readonly worktree = computed(() => buildAuthoringTree(this.draftFiles()));
  readonly treeTheme = signal<'vs-dark' | 'vs-light'>(
    document.documentElement.dataset['theme'] === 'dark' ? 'vs-dark' : 'vs-light',
  );
  readonly creationMode = signal<'file' | 'folder' | 'template' | null>(null);
  readonly newName = signal('');
  readonly templateKind = signal<AuthoringTemplate>('java');
  readonly creationError = signal('');
  readonly contextPoint = signal<{ x: number; y: number } | null>(null);
  private contextOrigin: HTMLElement | null = null;
  readonly creationMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'file', label: this.i18n.t('practicalAuthoringV2.newFile'), disabled: this.saving() },
      {
        id: 'folder',
        label: this.i18n.t('practicalAuthoringV2.newFolder'),
        disabled: this.saving(),
      },
      {
        id: 'template',
        label: this.i18n.t('practicalAuthoringV2.fromTemplate'),
        disabled: this.saving(),
      },
    ];
  });
  readonly templateOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return Object.keys(AUTHORING_TEMPLATE_PATHS).map(value => ({
      value,
      label: this.i18n.t(`practicalAuthoringV2.templates.${value}`),
    }));
  });
  readonly openFiles = computed(() =>
    this.openPaths()
      .map(path => this.draftFiles().find(file => file.path === path))
      .filter((file): file is WorkspaceFileDto => !!file),
  );
  readonly folderPaths = computed(() =>
    this.draftFiles()
      .filter(file => file.path.endsWith('/.gitkeep'))
      .map(file => file.path.slice(0, -9))
      .sort(),
  );
  readonly draftFiles = signal<WorkspaceFileDto[]>([]);
  readonly saving = signal(false);
  readonly saveMessage = signal('');
  private readonly baseline = signal<WorkspaceFileDto[]>([]);
  private seededFor: string | undefined;

  readonly challengeTitle = computed(() => {
    const challenge = this.service.challenge.hasValue()
      ? this.service.challenge.value()
      : undefined;
    return challenge?.title ?? this.challengeId();
  });
  readonly treeFiles = computed(() =>
    this.draftFiles()
      .filter(file => !file.path.endsWith('/.gitkeep'))
      .sort((a, b) => a.path.localeCompare(b.path)),
  );
  readonly projectFiles = computed(() =>
    this.treeFiles().filter(file => this.groupForPath(file.path) === 'project'),
  );
  readonly publicFiles = computed(() =>
    this.treeFiles().filter(file => this.groupForPath(file.path) === 'public-tests'),
  );
  readonly privateFiles = computed(() =>
    this.treeFiles().filter(file => this.groupForPath(file.path) === 'private-tests'),
  );
  readonly selectedFile = computed(() =>
    this.draftFiles().find(file => file.path === this.selectedPath()),
  );
  isDirty(path?: string): boolean {
    const baseline = this.baseline();
    const draft = this.draftFiles();
    if (path)
      return (
        baseline.find(file => file.path === path)?.content !==
        draft.find(file => file.path === path)?.content
      );
    return (
      baseline.some(
        file => file.content !== draft.find(item => item.path === file.path)?.content,
      ) || baseline.length !== draft.length
    );
  }
  readonly dirtyPaths = computed(() =>
    this.draftFiles()
      .filter(
        file => this.baseline().find(saved => saved.path === file.path)?.content !== file.content,
      )
      .map(file => file.path),
  );

  private groupForPath(path: string): 'project' | 'public-tests' | 'private-tests' {
    if (path.startsWith(PRIVATE_TESTS_PATH)) return 'private-tests';
    if (path.startsWith(PUBLIC_TESTS_PATH)) return 'public-tests';
    return 'project';
  }

  constructor() {
    const themeObserver = new MutationObserver(() =>
      this.treeTheme.set(
        document.documentElement.dataset['theme'] === 'dark' ? 'vs-dark' : 'vs-light',
      ),
    );
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    inject(DestroyRef).onDestroy(() => themeObserver.disconnect());
    effect(() => {
      const id = this.challengeId();
      this.service.select(id);
      if (this.seededFor !== id) {
        this.seededFor = undefined;
        this.selectedPath.set(null);
        this.openPaths.set([]);
        this.selectedFolder.set('');
        this.creationMode.set(null);
        this.contextPoint.set(null);
        this.baseline.set([]);
        this.draftFiles.set([]);
      }
      if (!this.filesResource.hasValue() || this.filesResource.isLoading() || this.seededFor === id)
        return;
      const files = [...(this.filesResource.value() ?? [])];
      this.seededFor = id;
      this.baseline.set(files.map(file => ({ ...file })));
      this.draftFiles.set(files.map(file => ({ ...file })));
      const first =
        files.find(file => file.path === MAIN_SOURCE_PATH) ??
        files
          .filter(file => !file.path.endsWith('/.gitkeep'))
          .sort((a, b) => a.path.localeCompare(b.path))[0];
      if (first) this.selectFile(first.path);
    });
  }

  selectFile(path: string): void {
    if (!this.draftFiles().some(file => file.path === path)) return;
    this.selectedPath.set(path);
    this.selectedFolder.set(path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
    this.openPaths.update(paths => (paths.includes(path) ? paths : [...paths, path]));
  }
  editContent(content: string, path = this.selectedPath()): void {
    if (!path) return;
    this.draftFiles.update(files =>
      files.map(file => (file.path === path ? { ...file, content } : file)),
    );
    this.saveMessage.set('');
  }
  cancelChanges(): void {
    this.draftFiles.set(this.baseline().map(file => ({ ...file })));
    this.openPaths.update(paths =>
      paths.filter(path => this.baseline().some(file => file.path === path)),
    );
    if (!this.openPaths().includes(this.selectedPath() ?? ''))
      this.selectedPath.set(this.openPaths()[0] ?? null);
    this.selectedFolder.set('');
    this.cancelCreation();
    this.saveMessage.set(this.i18n.t('practicalAuthoringV2.discarded'));
  }
  save(): void {
    if (!this.isDirty() || this.saving()) return;
    this.saving.set(true);
    const savedFiles = this.draftFiles().map(file => ({ ...file }));
    this.service
      .syncTemplate(
        savedFiles.map(file => ({ path: file.path, content: file.content })),
        [],
      )
      .subscribe({
        next: () => {
          this.baseline.set(savedFiles);
          this.saveMessage.set(this.i18n.t('practicalAuthoringV2.saved'));
          this.saving.set(false);
        },
        error: () => {
          this.saveMessage.set(this.i18n.t('practicalAuthoringV2.saveError'));
          this.saving.set(false);
        },
      });
  }
  closeFile(path: string): void {
    const index = this.openPaths().indexOf(path);
    if (index < 0) return;
    this.openPaths.update(paths => paths.filter(item => item !== path));
    if (this.selectedPath() === path) {
      this.selectedPath.set(this.openPaths()[Math.min(index, this.openPaths().length - 1)] ?? null);
    }
    afterNextRender(
      () => {
        const root = this.explorer()?.nativeElement.closest('.editor-layout');
        root
          ?.querySelector<HTMLButtonElement>('app-authoring-open-files button[aria-pressed="true"]')
          ?.focus();
        if (!this.openPaths().length) this.explorer()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  beginCreation(mode: 'file' | 'folder' | 'template', directory = ''): void {
    if (this.saving()) return;
    this.contextPoint.set(null);
    this.creationMode.set(mode);
    this.creationError.set('');
    this.creationDirectory.set(directory);
    this.newName.set(
      mode === 'template' ? this.fileName(AUTHORING_TEMPLATE_PATHS[this.templateKind()]) : '',
    );
    afterNextRender(
      () => this.creationForm()?.nativeElement.querySelector<HTMLInputElement>('input')?.focus(),
      { injector: this.injector },
    );
  }
  chooseTemplate(value: string): void {
    if (!(value in AUTHORING_TEMPLATE_PATHS)) return;
    const kind = value as AuthoringTemplate;
    this.templateKind.set(kind);
    this.newName.set(this.fileName(AUTHORING_TEMPLATE_PATHS[kind]));
    this.creationError.set('');
  }
  cancelCreation(): void {
    this.creationMode.set(null);
    this.creationError.set('');
    this.explorer()?.nativeElement.focus();
  }
  createEntry(event?: Event): void {
    event?.preventDefault();
    const mode = this.creationMode();
    if (!mode || this.saving()) return;
    const name = this.newName().trim();
    const path = this.creationDirectory() ? `${this.creationDirectory()}/${name}` : name;
    if (name.includes('/') || !isValidAuthoringPath(name) || !isValidAuthoringPath(path)) {
      this.creationError.set(this.i18n.t('practicalAuthoringV2.invalidPath'));
      return;
    }
    const files = this.draftFiles();
    if (
      files.some(
        file =>
          file.path.toLowerCase() === path.toLowerCase() ||
          file.path.toLowerCase().startsWith(`${path.toLowerCase()}/`) ||
          path.toLowerCase().startsWith(`${file.path.toLowerCase()}/`),
      )
    ) {
      this.creationError.set(this.i18n.t('practicalAuthoringV2.pathExists'));
      return;
    }
    const content = mode === 'template' ? buildAuthoringTemplate(this.templateKind(), path) : '';
    if (content === null) {
      this.creationError.set(this.i18n.t('practicalAuthoringV2.invalidTemplatePath'));
      return;
    }
    const file = { path: mode === 'folder' ? `${path}/.gitkeep` : path, content };
    this.draftFiles.update(current => [...current, file]);
    this.creationMode.set(null);
    this.creationError.set('');
    this.saveMessage.set(
      this.i18n.t(
        mode === 'folder'
          ? 'practicalAuthoringV2.folderCreated'
          : 'practicalAuthoringV2.fileCreated',
        { path },
      ),
    );
    if (mode === 'folder') this.selectedFolder.set(path);
    else this.selectFile(path);
  }
  onTreeSelection(path: string): void {
    if (this.draftFiles().some(file => file.path === path)) this.selectFile(path);
    else this.selectedFolder.set(path);
  }
  openTreeContextMenu(context: WorktreeContext): void {
    this.contextOrigin = context.origin;
    this.selectedFolder.set(context.directory);
    this.contextPoint.set({
      x: Math.max(8, Math.min(context.x, window.innerWidth - 272)),
      y: Math.max(8, Math.min(context.y, window.innerHeight - 200)),
    });
  }
  openContextMenu(event: MouseEvent): void {
    event.preventDefault();
    this.openTreeContextMenu({
      directory: '',
      x: event.clientX,
      y: event.clientY,
      origin: event.target instanceof HTMLElement ? event.target : this.explorer()!.nativeElement,
    });
  }
  onExplorerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    const target = event.target as HTMLElement;
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 16,
        clientY: rect.top + 16,
      }),
    );
  }
  onCreationMenuPick(id: string): void {
    if (id === 'file' || id === 'folder' || id === 'template')
      this.beginCreation(id, this.selectedFolder());
  }
  dismissContextMenu(): void {
    this.contextPoint.set(null);
    const origin = this.contextOrigin?.closest<HTMLElement>('button, a, input, select, [tabindex]');
    if (origin?.isConnected) origin.focus();
    else this.explorer()?.nativeElement.focus();
  }
  fileName(path: string): string {
    return path.split('/').pop() ?? path;
  }
  languageForPath(path: string): string {
    const languages: Record<string, string> = {
      java: 'java',
      json: 'json',
      xml: 'xml',
      md: 'markdown',
    };
    return languages[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'plaintext';
  }
}
