import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { isWellFormedIdentifier } from '../../data-access/attempt-workspace.state';
import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
} from '../../data-access/challenge-authoring.service';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import {
  describeWriteHttpError,
  describeWriteHttpResponseError,
} from '../../data-access/write-http-error';

/**
 * Kind of template file the professor can add. It decides the repository
 * directory (the layout lives in one place here, mirroring the backend rule)
 * and, for tests, the visibility the case carries.
 */
type TemplateFileKind = 'starter' | 'test-public' | 'test-private';

/**
 * Repository directory of each kind of template file.
 */
const TEMPLATE_DIRECTORIES: Record<TemplateFileKind, string> = {
  starter: 'template/starter',
  'test-public': 'template/tests/public',
  'test-private': 'template/tests/private',
};

/**
 * Visibility a test case carries, matching the backend contract.
 */
const CASE_VISIBILITY: Record<TemplateFileKind, 'PUBLIC' | 'PRIVATE'> = {
  starter: 'PUBLIC',
  'test-public': 'PUBLIC',
  'test-private': 'PRIVATE',
};

/**
 * Extension of a test case file. The backend only counts a public case when it
 * is a `.json` file under `tests/public/`.
 */
const CASE_EXTENSION = '.json';

/**
 * Tells whether a kind is a test case (as opposed to the starter code).
 * @param kind kind of template file
 * @returns whether the kind is a test case
 */
const isTestKind = (kind: TemplateFileKind): boolean => kind !== 'starter';

/**
 * Builds the repository path of a new template file from its kind and name.
 * @param kind kind of template file
 * @param name the file name typed by the professor
 * @returns the repository relative path
 */
const buildFilePath = (kind: TemplateFileKind, name: string): string => {
  const cleaned = name.trim();
  if (!isTestKind(kind)) {
    return `${TEMPLATE_DIRECTORIES.starter}/${cleaned}`;
  }
  const withExtension = cleaned.endsWith(CASE_EXTENSION) ? cleaned : `${cleaned}${CASE_EXTENSION}`;
  return `${TEMPLATE_DIRECTORIES[kind]}/${withExtension}`;
};

/**
 * Builds the initial content of a new template file. A test starts from a JSON
 * case template so the professor only fills the fields; the starter starts
 * empty.
 * @param kind kind of template file
 * @returns the initial file content
 */
const buildFileContent = (kind: TemplateFileKind): string => {
  if (!isTestKind(kind)) {
    return '';
  }
  return JSON.stringify(
    {
      name: '',
      input: '',
      expectedOutput: '',
      visibility: CASE_VISIBILITY[kind],
      code: null,
    },
    null,
    2,
  );
};

/**
 * Container page for the professor authoring flow (G05): edit the statement and
 * the template content of a challenge. The statement is written once here and
 * the backend re-derives the `consigna.md` file on the template. The content
 * files (starter and test cases) are edited as a working copy: the professor
 * adds, edits or retires files and commits them together. Adding a file only
 * asks for its kind and name, so the professor never types the layout path.
 */
@Component({
  selector: 'app-challenge-content-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
  ],
  template: `
    <section class="content">
      <a routerLink="/challenges/practical/authoring" class="content__back">← Mis desafíos</a>

      @if (challenge.isLoading() || filesResource.isLoading()) {
        <generic-spinner label="Cargando el desafío..." />
      } @else if (challenge.error() || filesResource.error()) {
        <generic-callout tone="red" title="No se pudo cargar el desafío">
          <p>Ocurrió un problema temporal. Volvé a intentarlo.</p>
          <generic-button variant="ghost" size="sm" (click)="service.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (challengeDetail(); as detail) {
        <header class="content__header">
          <h1>{{ detail.title }}</h1>
          <span class="content__id">{{ detail.id }}</span>
        </header>

        @if (status(); as content) {
          @if (content.complete) {
            <generic-callout tone="green" title="Contenido completo">
              <p>El desafío tiene todo lo necesario para publicarse.</p>
            </generic-callout>
          } @else {
            <generic-callout tone="gold" title="Contenido incompleto">
              <p>Falta completar: {{ content.missing.join(', ') }}</p>
            </generic-callout>
          }
        }

        <section class="card">
          <h2>Consigna</h2>
          @if (statementError(); as message) {
            <generic-callout tone="red" title="No se pudo guardar la consigna">
              <p>{{ message }}</p>
            </generic-callout>
          }
          @if (statementSaved()) {
            <generic-callout tone="green" title="Consigna guardada" />
          }
          <form [formGroup]="statementForm" (ngSubmit)="saveStatement()">
            <textarea rows="6" formControlName="statement"></textarea>
            <generic-button
              variant="gold"
              size="sm"
              type="submit"
              [disabled]="statementForm.invalid || savingStatement()"
            >
              {{ savingStatement() ? 'Guardando...' : 'Guardar consigna' }}
            </generic-button>
          </form>
        </section>

        <section class="card">
          <h2>Contenido del template</h2>
          @if (contentError(); as message) {
            <generic-callout tone="red" title="No se pudo guardar el contenido">
              <p>{{ message }}</p>
            </generic-callout>
          }
          @if (contentSaved()) {
            <generic-callout tone="green" title="Contenido guardado" />
          }

          @if (draft().length === 0) {
            <generic-empty-state
              title="El template no tiene archivos"
              description="Agregá el starter y al menos un caso de prueba."
            />
          } @else {
            <ul class="files">
              @for (file of draft(); track file.path) {
                <li class="files__item">
                  <div class="files__head">
                    <span class="files__path">{{ file.path }}</span>
                    <generic-button variant="ghost" size="sm" (click)="removeFile(file.path)">
                      Retirar
                    </generic-button>
                  </div>
                  <textarea
                    rows="5"
                    [value]="file.content"
                    (input)="onFileContent(file.path, $event)"
                  ></textarea>
                </li>
              }
            </ul>
          }

          <form [formGroup]="addForm" (ngSubmit)="addFile()" class="add">
            <h3>Agregar archivo</h3>
            <div class="add__row">
              <select id="kind" formControlName="kind" (change)="onKindChange()">
                <option value="starter">Starter (código base)</option>
                <option value="test-public">Test público</option>
                <option value="test-private">Test privado</option>
              </select>
              <input
                id="name"
                [placeholder]="isTestSelected() ? 'suma.json' : 'Main.java'"
                formControlName="name"
              />
            </div>
            <p class="add__hint">
              Se va a crear en
              <code>{{ addPreview() }}</code>
              @if (isTestSelected()) {
                — los tests van en formato JSON.
              }
            </p>
            <textarea
              rows="5"
              [placeholder]="isTestSelected() ? 'JSON del caso' : 'Código del starter'"
              formControlName="content"
            ></textarea>
            @if (addError(); as message) {
              <p class="add__error">{{ message }}</p>
            }
            <generic-button variant="ghost" size="sm" type="submit" [disabled]="addForm.invalid">
              Agregar
            </generic-button>
          </form>

          <generic-button
            variant="gold"
            size="sm"
            [disabled]="savingContent()"
            (click)="saveContent()"
          >
            {{ savingContent() ? 'Guardando...' : 'Guardar contenido' }}
          </generic-button>
        </section>
      } @else {
        <generic-empty-state
          title="Desafío no encontrado"
          description="El desafío no existe o no sos su creador."
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .content {
        display: grid;
        gap: 1.5rem;
      }

      .content__back {
        color: var(--tpi-primary, #0056b3);
        text-decoration: none;
      }

      .content__header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 1rem;
      }

      .content__id {
        color: var(--tpi-text-secondary, #6b7280);
        font-size: 0.75rem;
      }

      .card {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
      }

      form {
        display: grid;
        gap: 0.75rem;
        justify-items: start;
      }

      textarea {
        width: 100%;
        box-sizing: border-box;
        padding: 0.5rem;
        border: 1px solid var(--tpi-border, #ccc);
        border-radius: 4px;
        font-family: monospace;
        font-size: 0.8125rem;
      }

      input,
      select {
        padding: 0.5rem;
        border: 1px solid var(--tpi-border, #ccc);
        border-radius: 4px;
        font: inherit;
      }

      .files {
        display: grid;
        gap: 0.75rem;
        padding: 0;
        list-style: none;
      }

      .files__item {
        display: grid;
        gap: 0.5rem;
      }

      .files__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }

      .files__path {
        font-family: monospace;
        font-size: 0.8125rem;
      }

      .add {
        border-top: 1px dashed var(--tpi-border, #e5e7eb);
        padding-top: 0.75rem;
      }

      .add__row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        width: 100%;
      }

      .add__row input {
        flex: 1;
        min-width: 12rem;
      }

      .add__hint {
        margin: 0;
        color: var(--tpi-text-secondary, #6b7280);
        font-size: 0.8125rem;
      }

      .add__hint code {
        font-family: monospace;
      }

      .add__error {
        margin: 0;
        color: var(--tpi-danger, #b91c1c);
        font-size: 0.8125rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeContentPageComponent {
  /**
   * Service that loads and edits the challenge content, exposed for the template.
   */
  readonly service = inject(ChallengeAuthoringService);

  private readonly fb = inject(NonNullableFormBuilder);

  /**
   * Challenge identifier carried by the route parameter.
   */
  readonly challengeId = input<string>();

  /**
   * Challenge detail resource, exposed for the template.
   */
  readonly challenge = this.service.challenge;

  /**
   * Template files resource, exposed for the template.
   */
  readonly filesResource = this.service.templateFiles;

  /**
   * Content readiness resource, exposed for the template.
   */
  readonly contentStatus = this.service.contentStatus;

  /**
   * Challenge detail, or undefined while the resource has no value.
   */
  readonly challengeDetail = computed(() =>
    this.challenge.hasValue() ? this.challenge.value() : undefined,
  );

  /**
   * Content readiness, or undefined while the resource has no value.
   */
  readonly status = computed(() =>
    this.contentStatus.hasValue() ? this.contentStatus.value() : undefined,
  );

  /**
   * Working copy of the template files the professor edits. It is seeded from
   * the loaded files and never clobbers edits on a background refresh.
   */
  readonly draft = signal<WorkspaceFileDto[]>([]);

  /**
   * Paths the template had when it was loaded, used to tell a removal (a path
   * that disappears) from a file that was only added in this session.
   */
  readonly originalPaths = signal<ReadonlySet<string>>(new Set());

  /**
   * Statement edit form.
   */
  readonly statementForm = this.fb.group({
    statement: ['', [Validators.required]],
  });

  /**
   * Form used to add a new file: its kind, its name and its content, so it is
   * created in a single step. The professor never types the layout path.
   */
  readonly addForm = this.fb.group({
    kind: ['starter' as TemplateFileKind, [Validators.required]],
    name: ['', [Validators.required]],
    content: [''],
  });

  /**
   * Live value of the add form, so the path preview stays reactive.
   */
  private readonly addValue = toSignal(this.addForm.valueChanges, {
    initialValue: this.addForm.getRawValue(),
  });

  /**
   * Whether the add form currently targets a test case.
   */
  readonly isTestSelected = computed(() => {
    const kind = this.addValue().kind;
    return kind !== undefined && isTestKind(kind);
  });

  /**
   * Preview of the repository path the add form would create.
   */
  readonly addPreview = computed(() => {
    const kind = this.addValue().kind ?? 'starter';
    const name = (this.addValue().name ?? '').trim();
    return name ? buildFilePath(kind, name) : `${TEMPLATE_DIRECTORIES[kind]}/`;
  });

  /**
   * Message of the last add attempt (for example, a duplicate path).
   */
  readonly addError = signal<string | undefined>(undefined);

  /**
   * Whether a statement save is in flight.
   */
  readonly savingStatement = signal(false);

  /**
   * Message of the last statement save failure, or undefined once it succeeds.
   */
  readonly statementError = signal<string | undefined>(undefined);

  /**
   * Whether the last statement save succeeded.
   */
  readonly statementSaved = signal(false);

  /**
   * Whether a content save is in flight.
   */
  readonly savingContent = signal(false);

  /**
   * Message of the last content save failure, or undefined once it succeeds.
   */
  readonly contentError = signal<string | undefined>(undefined);

  /**
   * Whether the last content save succeeded.
   */
  readonly contentSaved = signal(false);

  /**
   * Challenge id already seeded into the form, so a refresh never clobbers edits.
   */
  private seededChallengeId: string | undefined;

  constructor() {
    // Selects the challenge once the route parameter is available.
    effect(() => {
      const id = this.challengeId();
      if (isWellFormedIdentifier(id)) {
        this.service.select(id);
      }
    });

    // Seeds the statement form once, per challenge.
    effect(() => {
      const id = this.challengeId();
      const detail = this.challengeDetail();
      if (!isWellFormedIdentifier(id) || !detail || this.seededChallengeId === id) {
        return;
      }
      this.seededChallengeId = id;
      this.statementForm.setValue({ statement: detail.statement });
    });

    // Seeds the working copy once, per challenge, from the loaded files.
    effect(() => {
      const id = this.challengeId();
      if (!this.filesResource.hasValue() || this.seededChallengeId !== id) {
        return;
      }
      const files = this.filesResource.value() ?? [];
      this.draft.set([...files]);
      this.originalPaths.set(new Set(files.map(file => file.path)));
    });
  }

  /**
   * Pre-fills the content with the template of the chosen kind when the kind
   * changes, so a test starts from the JSON case template.
   */
  onKindChange(): void {
    this.addForm.controls.content.setValue(buildFileContent(this.addForm.controls.kind.value));
  }

  /**
   * Adds a file to the working copy, composing the path from its kind and name.
   */
  addFile(): void {
    if (this.addForm.invalid) {
      return;
    }
    const { kind, name, content } = this.addForm.getRawValue();
    const path = buildFilePath(kind, name);
    if (this.draft().some(file => file.path === path)) {
      this.addError.set('Ya existe un archivo con esa ruta.');
      return;
    }
    this.addError.set(undefined);
    this.draft.update(files => [...files, { path, content }]);
    this.addForm.controls.name.reset('');
    this.addForm.controls.content.setValue(buildFileContent(kind));
  }

  /**
   * Removes a file from the working copy. If it was already committed, the next
   * save retires it from the template (the branch history keeps it).
   * @param path repository relative path
   */
  removeFile(path: string): void {
    this.draft.update(files => files.filter(file => file.path !== path));
  }

  /**
   * Replaces the content of a file in the working copy.
   * @param path repository relative path
   * @param event input event of the textarea
   */
  onFileContent(path: string, event: Event): void {
    const content = (event.target as HTMLTextAreaElement).value;
    this.draft.update(files =>
      files.map(file => (file.path === path ? { ...file, content } : file)),
    );
  }

  /**
   * Saves the statement. The backend re-derives the `consigna.md` file.
   */
  saveStatement(): void {
    if (this.statementForm.invalid) {
      return;
    }
    const { statement } = this.statementForm.getRawValue();
    this.savingStatement.set(true);
    this.statementError.set(undefined);
    this.statementSaved.set(false);
    this.service.updateStatement(statement).subscribe({
      next: () => {
        this.savingStatement.set(false);
        this.statementSaved.set(true);
        this.challenge.reload();
        this.contentStatus.reload();
      },
      error: (error: unknown) => {
        this.savingStatement.set(false);
        this.statementError.set(this.describeWriteError(error, 'guardar la consigna'));
      },
    });
  }

  /**
   * Commits the template content of the working copy. A file that was present
   * when the template was loaded and is gone now is retired from the template.
   * The backend rejects a save that would leave the content incomplete with a
   * 400, which is surfaced as a clear message.
   */
  saveContent(): void {
    const files = this.draft();
    const currentPaths = new Set(files.map(file => file.path));
    const deletedPaths = [...this.originalPaths()].filter(path => !currentPaths.has(path));
    this.savingContent.set(true);
    this.contentError.set(undefined);
    this.contentSaved.set(false);
    this.service.syncTemplate(files, deletedPaths).subscribe({
      next: () => {
        this.savingContent.set(false);
        this.contentSaved.set(true);
        this.filesResource.reload();
        this.contentStatus.reload();
      },
      error: (error: unknown) => {
        this.savingContent.set(false);
        this.contentError.set(this.describeWriteError(error, 'guardar el contenido'));
      },
    });
  }

  /**
   * Builds a user-facing message for a failed authoring write.
   * @param error the caught error
   * @param action the action that failed
   * @returns the message shown to the professor
   */
  private describeWriteError(error: unknown, action: string): string {
    if (error instanceof ChallengeAuthoringWriteError) {
      const details = describeWriteHttpError(error, `No se pudo ${action}`);
      if (details && (error.title || error.detail || error.type || error.retryAfter)) {
        return details;
      }
      if (error.status === 400) {
        return `No se pudo ${action}: el contenido quedaría incompleto. Revisá lo que falta.`;
      }
      return details ?? `No se pudo ${action} (HTTP ${error.status}).`;
    }
    return (
      describeWriteHttpResponseError(error, action) ??
      `No se pudo ${action}. Revisá tu conexión e intentá de nuevo.`
    );
  }
}
