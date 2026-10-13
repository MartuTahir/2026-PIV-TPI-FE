import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';
import { MonacoTreeElement, NgxMonacoTreeComponent } from 'ngx-monaco-tree';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { ChallengeAuthoringService } from '../../data-access/challenge-authoring.service';
import { TemplateFileEditorComponent } from '../../ui/template-file-editor/template-file-editor.component';

const MAIN_SOURCE_PATH = 'src/main/java/ar/edu/utn/Main.java';
const PUBLIC_TESTS_PATH = 'src/test/java/ar/edu/utn/visible/';
const PRIVATE_TESTS_PATH = 'tests/src/test/java/ar/edu/utn/hidden/';

interface TreeNode extends MonacoTreeElement {
  readonly name: string;
  readonly content?: TreeNode[];
  readonly path?: string;
}

/** Isolated v2 authoring screen. Server paths remain the identity for every edit and save. */
@Component({
  selector: 'app-template-authoring-v2-page',
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    NgxMonacoTreeComponent,
    TemplateFileEditorComponent,
  ],
  template: `
    <div class="ide-shell">
      <header class="ide-topbar">
        <a routerLink="/challenges" class="brand" aria-label="Volver a desafíos">
          <span class="brand__mark">T</span>
          <span>
            TPI
            <b>ARCADE</b>
          </span>
        </a>
        <nav aria-label="Navegación principal" class="topnav">
          <a routerLink="/challenges">Desafíos</a>
          <span aria-current="page">Autoría</span>
        </nav>
        <div class="topbar__identity">
          <span class="online-dot" aria-hidden="true"></span>
          Profesor
        </div>
      </header>
      <aside class="ide-rail" aria-label="Herramientas">
        <a
          class="rail__item rail__item--active"
          href="#workspace"
          aria-label="Archivos"
          aria-current="page"
        >
          <i class="codicon codicon-files" aria-hidden="true"></i>
        </a>
        <a class="rail__item" routerLink="/challenges" aria-label="Volver a desafíos">
          <i class="codicon codicon-arrow-left" aria-hidden="true"></i>
        </a>
      </aside>
      <main id="workspace" class="workspace" [attr.aria-busy]="filesResource.isLoading()">
        <header class="challenge-header">
          <div class="challenge-heading">
            <nav class="breadcrumbs" aria-label="Migas de pan">
              <a routerLink="/challenges">Desafíos</a>
              <span aria-hidden="true">/</span>
              <span>Autoría</span>
            </nav>
            <h1>{{ challengeTitle() }}</h1>
            <p class="challenge-id">{{ challengeId() }}</p>
          </div>
          <div class="challenge-actions">
            <span class="status" [class.status--dirty]="isDirty()">
              <span class="status__dot" aria-hidden="true"></span>
              {{ saveMessage() || (isDirty() ? 'Cambios sin guardar' : 'Sin cambios') }}
            </span>
            <generic-button
              variant="ghost"
              size="md"
              [disabled]="!isDirty() || saving()"
              (click)="cancelChanges()"
            >
              Cancelar
            </generic-button>
            <generic-button
              variant="gold"
              size="md"
              [disabled]="!isDirty() || saving()"
              (click)="save()"
            >
              {{ saving() ? 'Guardando…' : 'Guardar cambios' }}
            </generic-button>
          </div>
        </header>
        <div class="integration-warning" role="note">
          <i class="codicon codicon-warning" aria-hidden="true"></i>
          <p>
            <strong>Plantilla de integración.</strong>
            Editá únicamente los archivos que llegaron desde el servidor; no se crean archivos
            nuevos desde esta pantalla.
          </p>
        </div>
        @if (filesResource.isLoading()) {
          <section class="state state--loading" aria-live="polite">
            <generic-spinner label="Cargando archivos de la plantilla…" />
            <p>Cargando archivos de la plantilla…</p>
          </section>
        } @else if (filesResource.error()) {
          <generic-callout class="state" tone="red" title="No se pudieron cargar los archivos">
            <p>Ocurrió un problema temporal. Revisá tu conexión y volvé a intentar.</p>
            <generic-button variant="secondary" size="sm" (click)="filesResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else if (!filesResource.hasValue()) {
          <section class="state state--loading" aria-live="polite">
            <generic-spinner label="Cargando archivos de la plantilla…" />
            <p>Cargando archivos de la plantilla…</p>
          </section>
        } @else if (treeFiles().length === 0) {
          <section class="state state--empty" role="status">
            <i class="codicon codicon-folder-opened" aria-hidden="true"></i>
            <h2>La plantilla todavía no tiene archivos</h2>
            <p>
              Este desafío no recibió archivos de plantilla. Volvé al catálogo o contactá a quien
              administra la integración.
            </p>
          </section>
        } @else if (selectedFile(); as file) {
          <section class="editor-layout" aria-label="Editor de archivos">
            <aside class="explorer" aria-label="Explorador de archivos">
              <div class="panel-heading">
                <h2>Explorador</h2>
                <span>{{ treeFiles().length }} archivos</span>
              </div>
              <div class="group-heading">
                <i class="codicon codicon-folder" aria-hidden="true"></i>
                PROYECTO
              </div>
              <div
                class="tree-wrap"
                role="tree"
                aria-label="Archivos de la plantilla"
                tabindex="0"
                (clickContextMenu)="ignoreTreeMutation($event)"
                (dragDropFile)="ignoreTreeDrop()"
              >
                <monaco-tree
                  [tree]="projectTree()"
                  [currentFile]="null"
                  theme="vs-dark"
                  width="100%"
                  height="100%"
                />
              </div>
              @if (projectFiles().length) {
                <ul class="project-files" role="tree" aria-label="Archivos del proyecto">
                  @for (projectFile of projectFiles(); track projectFile.path) {
                    <li role="none">
                      <button
                        type="button"
                        role="treeitem"
                        [attr.tabindex]="projectFiles()[0].path === projectFile.path ? 0 : -1"
                        [attr.aria-selected]="selectedPath() === projectFile.path"
                        [class.test-file--active]="selectedPath() === projectFile.path"
                        [attr.aria-current]="selectedPath() === projectFile.path ? 'true' : null"
                        (click)="selectFile(projectFile.path)"
                        (keydown)="onFileTreeKeydown($event, projectFile.path)"
                      >
                        <i class="codicon codicon-file-code" aria-hidden="true"></i>
                        <span>{{ fileName(projectFile.path) }}</span>
                        <small>{{ projectFile.path }}</small>
                      </button>
                    </li>
                  }
                </ul>
              }
              @if (publicFiles().length || privateFiles().length) {
                <div class="group-heading group-heading--tests">
                  <i class="codicon codicon-beaker" aria-hidden="true"></i>
                  TESTS
                </div>
                @if (publicFiles().length) {
                  <p class="group-note">Visibles para estudiantes</p>
                  <ul class="test-files" role="tree" aria-label="Tests visibles">
                    @for (testFile of publicFiles(); track testFile.path) {
                      <li role="none">
                        <button
                          type="button"
                          role="treeitem"
                          [attr.aria-selected]="selectedPath() === testFile.path"
                          [attr.tabindex]="publicFiles()[0].path === testFile.path ? 0 : -1"
                          [class.test-file--active]="selectedPath() === testFile.path"
                          [attr.aria-current]="selectedPath() === testFile.path ? 'true' : null"
                          (click)="selectFile(testFile.path)"
                          (keydown)="onFileTreeKeydown($event, testFile.path, publicFiles())"
                        >
                          <i class="codicon codicon-file-code" aria-hidden="true"></i>
                          <span>{{ fileName(testFile.path) }}</span>
                        </button>
                      </li>
                    }
                  </ul>
                }
                @if (privateFiles().length) {
                  <p class="group-note">Privados · solo docentes</p>
                  <ul class="test-files" role="tree" aria-label="Tests privados">
                    @for (testFile of privateFiles(); track testFile.path) {
                      <li role="none">
                        <button
                          type="button"
                          role="treeitem"
                          [attr.aria-selected]="selectedPath() === testFile.path"
                          [attr.tabindex]="privateFiles()[0].path === testFile.path ? 0 : -1"
                          [class.test-file--active]="selectedPath() === testFile.path"
                          [attr.aria-current]="selectedPath() === testFile.path ? 'true' : null"
                          (click)="selectFile(testFile.path)"
                          (keydown)="onFileTreeKeydown($event, testFile.path, privateFiles())"
                        >
                          <i class="codicon codicon-file-code" aria-hidden="true"></i>
                          <span>{{ fileName(testFile.path) }}</span>
                        </button>
                      </li>
                    }
                  </ul>
                }
              }
            </aside>
            <section class="editor" aria-label="Editor de código">
              <nav class="file-tabs" aria-label="Archivos abiertos">
                <button type="button" class="file-tab" [class.file-tab--active]="true">
                  <i class="codicon codicon-file-code" aria-hidden="true"></i>
                  {{ fileName(file.path) }}
                  @if (isDirty(file.path)) {
                    <span class="dirty-mark" aria-label="Modificado"></span>
                  }
                </button>
              </nav>
              <div class="pathbar">
                <i class="codicon codicon-folder" aria-hidden="true"></i>
                <span>{{ file.path }}</span>
              </div>
              <app-template-file-editor
                [files]="draftFiles()"
                [selectedPath]="selectedPath() ?? undefined"
                [modifiedPaths]="dirtyPaths()"
                (contentChange)="editContent($event.content, $event.path)"
              />
            </section>
          </section>
        }
        <p class="sr-status" aria-live="polite">{{ saveMessage() }}</p>
      </main>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100%;
        color: var(--tpi-text);
        background: var(--tpi-bg);
      }
      .ide-shell {
        min-height: 100vh;
        display: grid;
        grid-template-columns: 3.25rem minmax(0, 1fr);
        grid-template-rows: 3.25rem minmax(0, 1fr);
        background: var(--tpi-bg);
      }
      .ide-topbar {
        grid-column: 1/-1;
        display: flex;
        align-items: center;
        gap: 2rem;
        padding: 0 1.25rem;
        border-bottom: 1px solid var(--tpi-border);
        background: var(--tpi-surface);
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        color: var(--tpi-text);
        text-decoration: none;
        font-size: 0.875rem;
        letter-spacing: 0.05em;
      }
      .brand b {
        color: var(--tpi-warning);
        font-size: 0.7rem;
        letter-spacing: 0.12em;
      }
      .brand__mark {
        display: grid;
        width: 1.75rem;
        aspect-ratio: 1;
        place-items: center;
        background: var(--tpi-warning);
        color: var(--tpi-bg);
        font-weight: 800;
        border-radius: 0.25rem;
      }
      .topnav {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        height: 100%;
        color: var(--tpi-text-secondary);
        font-size: 0.8125rem;
      }
      .topnav a {
        color: inherit;
        text-decoration: none;
      }
      .topnav [aria-current] {
        display: grid;
        align-items: center;
        height: 100%;
        border-bottom: 2px solid var(--tpi-warning);
        color: var(--tpi-text);
      }
      .topbar__identity {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: var(--tpi-text-secondary);
        font-size: 0.8125rem;
      }
      .online-dot,
      .status__dot {
        width: 0.5rem;
        height: 0.5rem;
        flex: none;
        border-radius: 50%;
        background: var(--tpi-success);
      }
      .ide-rail {
        grid-column: 1;
        grid-row: 2;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 0.75rem 0.25rem;
        background: var(--tpi-surface);
        border-right: 1px solid var(--tpi-border);
      }
      .rail__item {
        display: grid;
        width: 2.5rem;
        height: 2.5rem;
        place-items: center;
        color: var(--tpi-text-secondary);
        text-decoration: none;
        border-left: 2px solid transparent;
        font-size: 1.1rem;
      }
      .rail__item--active {
        color: var(--tpi-warning);
        border-left-color: var(--tpi-warning);
      }
      .workspace {
        grid-column: 2;
        grid-row: 2;
        min-width: 0;
        padding: 1.25rem clamp(1rem, 2vw, 2rem) 1.5rem;
        display: grid;
        align-content: start;
        gap: 1rem;
      }
      .challenge-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }
      .challenge-heading h1 {
        margin: 0.45rem 0 0.15rem;
        font-size: 1.3rem;
        line-height: 1.3;
      }
      .breadcrumbs {
        display: flex;
        gap: 0.5rem;
        color: var(--tpi-text-secondary);
        font-size: 0.75rem;
      }
      .breadcrumbs a {
        color: inherit;
        text-decoration: none;
      }
      .challenge-id {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-family: monospace;
        font-size: 0.75rem;
      }
      .challenge-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .status {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        margin-right: 0.5rem;
        color: var(--tpi-text-secondary);
        font-size: 0.75rem;
      }
      .status--dirty .status__dot {
        background: var(--tpi-warning);
      }
      .integration-warning {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-warning);
        border-radius: var(--tpi-radius-sm, 0.375rem);
        background: color-mix(in srgb, var(--tpi-warning) 9%, var(--tpi-surface));
        color: var(--tpi-text);
      }
      .integration-warning i {
        color: var(--tpi-warning);
        font-size: 1.1rem;
      }
      .integration-warning p {
        margin: 0;
        font-size: 0.8125rem;
        line-height: 1.5;
      }
      .editor-layout {
        display: grid;
        grid-template-columns: minmax(14rem, 18rem) minmax(0, 1fr);
        min-height: min(68vh, 50rem);
        border: 1px solid var(--tpi-border);
        background: var(--tpi-surface);
      }
      .explorer {
        min-width: 0;
        padding: 0.9rem 0;
        border-right: 1px solid var(--tpi-border);
      }
      .panel-heading {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 0 0.9rem 0.9rem;
      }
      .panel-heading h2 {
        margin: 0;
        font-size: 0.8125rem;
        font-weight: 650;
      }
      .panel-heading span {
        color: var(--tpi-text-secondary);
        font-size: 0.6875rem;
      }
      .group-heading {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.65rem 0.9rem;
        border-top: 1px solid var(--tpi-border);
        color: var(--tpi-text-secondary);
        font-size: 0.65rem;
        letter-spacing: 0.09em;
      }
      .group-heading--tests {
        margin-top: 0.5rem;
      }
      .group-note {
        margin: 0.2rem 0.9rem;
        color: var(--tpi-text-secondary);
        font-size: 0.6875rem;
        line-height: 1.5;
      }
      .tree-wrap {
        height: 20rem;
        overflow: auto;
        outline: none;
      }
      .tree-wrap:focus-visible {
        box-shadow: inset 0 0 0 2px var(--tpi-warning);
      }
      .test-files {
        display: grid;
        gap: 0.125rem;
        margin: 0;
        padding: 0 0.5rem;
        list-style: none;
      }
      .test-files button {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
        min-height: 2rem;
        padding: 0.25rem 0.5rem;
        border: 0;
        background: transparent;
        color: var(--tpi-text);
        text-align: left;
        font: inherit;
        font-size: 0.75rem;
        cursor: pointer;
      }
      .test-files button:hover,
      .test-files button.test-file--active {
        background: color-mix(in srgb, var(--tpi-warning) 18%, transparent);
      }
      .test-files button:focus-visible {
        outline: 2px solid var(--tpi-warning);
        outline-offset: 1px;
      }
      .project-files {
        display: grid;
        gap: 0.125rem;
        margin: 0;
        padding: 0 0.5rem;
        list-style: none;
      }
      .project-files button {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        align-items: center;
        gap: 0.25rem 0.5rem;
        width: 100%;
        min-height: 2rem;
        padding: 0.25rem 0.5rem;
        border: 0;
        background: transparent;
        color: var(--tpi-text);
        text-align: left;
        font: inherit;
        font-size: 0.75rem;
        cursor: pointer;
      }
      .project-files small {
        grid-column: 2;
        color: var(--tpi-text-secondary);
        font-size: 0.625rem;
        overflow-wrap: anywhere;
      }
      .project-files button:hover,
      .project-files button.test-file--active {
        background: color-mix(in srgb, var(--tpi-warning) 18%, transparent);
      }
      .project-files button:focus-visible {
        outline: 2px solid var(--tpi-warning);
        outline-offset: 1px;
      }
      /* ngx-monaco-tree has no keyboard semantics: expose rows as focusable treeitems and arrow-key selection through the host. */
      .tree-wrap ::ng-deep .monaco-tree-icons {
        display: none !important;
      }
      .tree-wrap ::ng-deep .monaco-tree-row {
        pointer-events: none !important;
        cursor: default !important;
      }
      .tree-wrap ::ng-deep .monaco-tree-row {
        cursor: pointer;
        outline: none;
      }
      .tree-wrap ::ng-deep .monaco-tree-row:focus-visible {
        box-shadow: inset 0 0 0 2px var(--tpi-warning);
      }
      .tree-wrap ::ng-deep .monaco-tree-row.active {
        background: color-mix(in srgb, var(--tpi-warning) 20%, transparent);
      }
      .tree-wrap ::ng-deep monaco-tree-context-menu {
        display: none !important;
      }
      .tree-wrap ::ng-deep .monaco-tree-context-menu {
        display: none !important;
      }
      .tree-wrap ::ng-deep .monaco-tree-row {
        pointer-events: none;
        cursor: default;
      }
      .tree-wrap ::ng-deep .monaco-tree-icons {
        display: none !important;
      }
      .editor {
        min-width: 0;
        display: grid;
        grid-template-rows: auto auto minmax(20rem, 1fr);
      }
      .file-tabs {
        display: flex;
        min-width: 0;
        overflow: auto;
        border-bottom: 1px solid var(--tpi-border);
      }
      .file-tab {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 2.5rem;
        padding: 0 0.9rem;
        border: 0;
        border-right: 1px solid var(--tpi-border);
        border-top: 2px solid var(--tpi-warning);
        background: var(--tpi-bg);
        color: var(--tpi-text);
        font: inherit;
        font-size: 0.75rem;
      }
      .dirty-mark {
        width: 0.45rem;
        height: 0.45rem;
        border-radius: 50%;
        background: var(--tpi-warning);
      }
      .pathbar {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        min-height: 2rem;
        padding: 0 0.9rem;
        color: var(--tpi-text-secondary);
        border-bottom: 1px solid var(--tpi-border);
        font-family: monospace;
        font-size: 0.6875rem;
        overflow: hidden;
      }
      .pathbar span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .state {
        display: grid;
        justify-items: center;
        gap: 0.75rem;
        padding: 3rem 1rem;
        text-align: center;
      }
      .state--loading {
        color: var(--tpi-text-secondary);
      }
      .state--empty {
        border: 1px dashed var(--tpi-border);
      }
      .state--empty i {
        font-size: 2rem;
        color: var(--tpi-warning);
      }
      .state h2,
      .state p {
        margin: 0;
      }
      .state p {
        max-width: 50ch;
        color: var(--tpi-text-secondary);
        line-height: 1.5;
      }
      .sr-status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
      }
      :focus-visible {
        outline: 2px solid var(--tpi-warning);
        outline-offset: 2px;
      }
      @media (max-width: 52rem) {
        .challenge-header {
          align-items: flex-start;
          flex-direction: column;
        }
        .challenge-actions {
          flex-wrap: wrap;
        }
        .editor-layout {
          grid-template-columns: minmax(0, 1fr);
        }
        .explorer {
          border-right: 0;
          border-bottom: 1px solid var(--tpi-border);
        }
        .tree-wrap {
          height: 12rem;
        }
        .editor {
          min-height: 26rem;
        }
      }
      @media (max-width: 35rem) {
        .ide-topbar {
          gap: 1rem;
          padding: 0 0.65rem;
        }
        .topnav {
          gap: 0.75rem;
        }
        .topbar__identity {
          display: none;
        }
        .workspace {
          padding: 0.9rem 0.65rem;
        }
        .challenge-actions {
          gap: 0.25rem;
        }
        .status {
          flex-basis: 100%;
        }
        .integration-warning {
          padding: 0.65rem;
        }
        .editor-status {
          gap: 0.65rem;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateAuthoringV2PageComponent implements AfterViewChecked {
  readonly challengeId = input.required<string>();
  readonly service = inject(ChallengeAuthoringService);
  readonly filesResource = this.service.templateFiles;
  readonly selectedPath = signal<string | null>(null);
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
    [...this.draftFiles()].sort((a, b) => a.path.localeCompare(b.path)),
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
  readonly projectTree = computed(() => this.toTree(this.projectFiles()));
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
  readonly lineNumbers = computed(() =>
    Array.from(
      { length: Math.max(1, this.selectedFile()?.content.split('\n').length ?? 1) },
      (_, index) => index + 1,
    ),
  );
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
    effect(() => {
      const id = this.challengeId();
      this.service.select(id);
      if (this.seededFor !== id) {
        this.seededFor = undefined;
        this.selectedPath.set(null);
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
        [...files].sort((a, b) => a.path.localeCompare(b.path))[0];
      this.selectedPath.set(first?.path ?? null);
    });
  }

  ngAfterViewChecked(): void {
    const wraps = Array.from(document.querySelectorAll<HTMLElement>('.tree-wrap'));
    for (const wrap of wraps) {
      const rows = Array.from(wrap.querySelectorAll<HTMLElement>('.monaco-tree-row'));
      rows.forEach(row => row.setAttribute('aria-hidden', 'true'));
    }
  }
  onFileTreeKeydown(
    event: KeyboardEvent,
    path: string,
    group: readonly WorkspaceFileDto[] = this.projectFiles(),
  ): void {
    const index = group.findIndex(file => file.path === path);
    const nextIndex =
      event.key === 'ArrowDown'
        ? index + 1
        : event.key === 'ArrowUp'
          ? index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? group.length - 1
              : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = group[Math.max(0, Math.min(group.length - 1, nextIndex))];
    if (next) this.selectFile(next.path);
  }
  private toTree(files: readonly WorkspaceFileDto[]): TreeNode[] {
    const root = new Map<string, TreeNode>();
    for (const file of files) {
      const parts = file.path.split('/');
      let nodes = root;
      parts.forEach((part, index) => {
        const isFile = index === parts.length - 1;
        const current = nodes.get(part);
        if (isFile) {
          nodes.set(part, { name: part, path: file.path });
          return;
        }
        const directory: TreeNode = current ?? { name: part, content: [] };
        nodes.set(part, directory);
        if (directory.content) nodes = this.childNodes(directory.content);
      });
    }
    return Array.from(root.values());
  }

  private childNodes(children: TreeNode[]): Map<string, TreeNode> {
    const nodes = new Map<string, TreeNode>();
    children.forEach(node => nodes.set(node.name, node));
    return new Proxy(nodes, {
      get(target, property) {
        if (property === 'set') {
          return (key: string, value: TreeNode): Map<string, TreeNode> => {
            const index = children.findIndex(child => child.name === key);
            if (index >= 0) children[index] = value;
            else children.push(value);
            target.set(key, value);
            return target;
          };
        }
        const value = Reflect.get(target, property, target) as unknown;
        return typeof value === 'function'
          ? (value.bind(target) as (...args: unknown[]) => unknown)
          : value;
      },
    });
  }

  selectFile(path: string): void {
    if (this.draftFiles().some(file => file.path === path)) this.selectedPath.set(path);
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
    this.saveMessage.set('Cambios descartados');
  }
  save(): void {
    if (!this.isDirty() || this.saving()) return;
    this.saving.set(true);
    this.service
      .syncTemplate(
        this.draftFiles().map(file => ({ path: file.path, content: file.content })),
        [],
      )
      .subscribe({
        next: () => {
          this.baseline.set(this.draftFiles().map(file => ({ ...file })));
          this.saveMessage.set('Cambios guardados');
          this.saving.set(false);
        },
        error: () => {
          this.saveMessage.set('No se pudieron guardar los cambios');
          this.saving.set(false);
        },
      });
  }
  ignoreTreeMutation(_action: unknown): void {
    this.saveMessage.set('');
  }
  ignoreTreeDrop(): void {
    this.saveMessage.set('');
  }
  fileName(path: string): string {
    return path.split('/').pop() ?? path;
  }
  languageForPath(path: string): string {
    return path.endsWith('.java') ? 'java' : 'plaintext';
  }
}
