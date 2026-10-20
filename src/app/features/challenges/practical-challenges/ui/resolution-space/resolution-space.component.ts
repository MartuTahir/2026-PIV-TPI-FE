import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { MonacoEditorComponent } from '../monaco/monaco-editor.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/**
 * Resolution space of a valid practical attempt: the integrated IDE area where
 * the student works on the files of the attempt Git workspace.
 *
 * Presentational component: it exposes one editor per file in an on-demand
 * buffer, seeded from the working copy the container owns and switched through
 * file tabs. Every edit is emitted upward so the container can track unsaved
 * changes and persist the local draft; persistence itself is the container's
 * job.
 */
@Component({
  selector: 'app-resolution-space',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    MonacoEditorComponent,
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericSpinner,
    GenericTabs,
    TPipe,
  ],
  template: `
    <section class="resolution-space">
      <header class="resolution-space__header">
        <div class="resolution-space__heading">
          <h2 class="resolution-space__title">{{ 'practicalUi.resolution.title' | t }}</h2>
          <p class="resolution-space__hint">{{ statusLabel() }}</p>
        </div>

        @if (!readOnly()) {
          <div class="resolution-space__actions">
            <generic-button
              variant="ghost"
              size="sm"
              destructive
              [disabled]="!hasUnsavedChanges() || saving() || submitting() || resetting()"
              (click)="discardRequested.emit()"
            >
              {{ 'practicalUi.resolution.discard' | t }}
            </generic-button>
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="saving() || submitting() || resetting()"
              (click)="resetRequested.emit()"
            >
              {{ 'practicalUi.resolution.reset' | t }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              [disabled]="saving() || submitting() || resetting() || files().length === 0"
              (click)="requestSave()"
            >
              {{ (saving() ? 'practicalUi.resolution.saving' : 'practicalUi.resolution.save') | t }}
            </generic-button>
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="!canSubmit()"
              (click)="confirmOpen.set(true)"
            >
              {{
                (submitting()
                  ? 'practicalUi.resolution.submitting'
                  : 'practicalUi.resolution.submit'
                ) | t
              }}
            </generic-button>
          </div>
        }
      </header>

      @if (files().length > 0) {
        <generic-tabs
          #fileTabsRef
          [tabs]="fileTabs()"
          [activeId]="activePath() ?? ''"
          (tabChange)="selectFile($event.id)"
        />

        <div
          role="tabpanel"
          [id]="fileTabsRef.panelId(activePath() ?? '')"
          [attr.aria-labelledby]="fileTabsRef.tabId(activePath() ?? '')"
        >
          @defer {
            <app-monaco-editor
              class="resolution-space__editor"
              [value]="activeContent()"
              (valueChange)="onContentChange($event)"
              [language]="language()"
              [readOnly]="readOnly()"
            />
          } @placeholder {
            <div class="resolution-space__editor-loading">
              <generic-spinner size="sm" [label]="'practicalUi.resolution.loadingEditor' | t" />
            </div>
          } @loading {
            <div class="resolution-space__editor-loading">
              <generic-spinner size="sm" [label]="'practicalUi.resolution.loadingEditor' | t" />
            </div>
          }
        </div>
      } @else {
        <p class="resolution-space__empty">{{ 'practicalUi.resolution.empty' | t }}</p>
      }

      <!--
        GenericModal instead of GenericConfirmModal: the kit confirmation closes itself before
        emitting and has no disabled confirm, so it would close without submitting when a file
        became unsaved. This dialog stays open, disables the confirm and says why.
      -->
      <generic-modal
        size="sm"
        [(open)]="confirmOpen"
        [title]="'practicalUi.resolution.confirmTitle' | t"
        [subtitle]="'practicalUi.resolution.confirmSubtitle' | t"
        [closeLabel]="'practicalUi.resolution.cancel' | t"
      >
        <p class="resolution-space__confirm-body">
          {{ 'practicalUi.resolution.confirmBody' | t }}
        </p>
        @if (hasUnsavedChanges()) {
          <generic-callout tone="warning" density="compact">
            {{ 'practicalUi.resolution.statusUnsaved' | t }}
          </generic-callout>
        }
        <div footer class="resolution-space__modal-actions">
          <generic-button
            variant="ghost"
            size="sm"
            cdkFocusInitial
            (click)="confirmOpen.set(false)"
          >
            {{ 'practicalUi.resolution.cancel' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            size="sm"
            [disabled]="!canSubmit()"
            (click)="confirmSubmit()"
          >
            {{ 'practicalUi.resolution.confirm' | t }}
          </generic-button>
        </div>
      </generic-modal>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .resolution-space {
        display: grid;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
        background: var(--tpi-surface, #ffffff);
      }

      .resolution-space__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .resolution-space__actions {
        display: flex;
        gap: 0.5rem;
      }

      .resolution-space__confirm-body {
        margin: 0 0 0.75rem;
      }

      .resolution-space__modal-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
      }

      .resolution-space__heading {
        display: grid;
        gap: 0.25rem;
      }

      .resolution-space__title,
      .resolution-space__hint {
        margin: 0;
      }

      .resolution-space__title {
        font-size: 1rem;
      }

      .resolution-space__hint {
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
      }

      .resolution-space__editor {
        display: block;
        min-height: 28rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
        overflow: hidden;
      }

      .resolution-space__editor-loading {
        display: grid;
        place-items: center;
        min-height: 28rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
      }

      .resolution-space__empty {
        margin: 0;
        padding: 2rem 1rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
        text-align: center;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResolutionSpaceComponent {
  protected readonly i18n = inject(I18nPort);

  /**
   * Files of the working copy the container owns, projected to the editor root.
   */
  readonly files = input<WorkspaceFileDto[]>([]);

  /**
   * Whether the space is read-only (e.g. the attempt was already submitted).
   */
  readonly readOnly = input(false);

  /**
   * Whether a save is currently in flight, disabling the Guardar button.
   */
  readonly saving = input(false);

  /**
   * Whether a submit is currently in flight, disabling the Entregar button.
   */
  readonly submitting = input(false);

  /**
   * Whether the original files are being fetched, disabling the reset actions.
   */
  readonly resetting = input(false);

  /**
   * Paths with changes not yet saved, used to flag the affected file tabs.
   */
  readonly dirtyPaths = input<readonly string[]>([]);

  /**
   * Monaco language identifier of the code being edited.
   */
  readonly language = input('plaintext');

  /**
   * Emitted when the student asks to discard the unsaved changes and go back
   * to the last saved version.
   */
  readonly discardRequested = output<void>();

  /**
   * Emitted when the student asks to reset the workspace to the original files
   * of the challenge.
   */
  readonly resetRequested = output<void>();

  /**
   * Emits the working copy with the active file's edits merged in on every
   * change, so the container can track unsaved changes and persist the draft.
   */
  readonly filesChanged = output<WorkspaceFileDto[]>();

  /**
   * Emits the whole working copy when the student clicks Guardar.
   */
  readonly saveRequested = output<WorkspaceFileDto[]>();

  /**
   * Emits the whole working copy once the student confirms the entrega.
   */
  readonly submitRequested = output<WorkspaceFileDto[]>();

  /**
   * Whether the entrega confirmation modal is open.
   */
  readonly confirmOpen = signal(false);

  /**
   * Path of the file whose content is currently shown in the editor.
   */
  readonly activePath = signal<string | undefined>(undefined);

  /** One tab per file; a file with unsaved changes says so in its label, not by color alone. */
  readonly fileTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const unsaved = this.i18n.t('practicalUi.resolution.unsavedDot');
    return this.files().map(file => ({
      id: file.path,
      label: this.isDirty(file.path)
        ? `${this.basename(file.path)} · ${unsaved}`
        : this.basename(file.path),
    }));
  });

  /**
   * Content of the active file, resolved from the working copy.
   */
  readonly activeContent = computed(() => {
    const path = this.activePath();
    if (!path) {
      return '';
    }
    return this.files().find(file => file.path === path)?.content ?? '';
  });

  /**
   * Whether the working copy has changes not yet saved.
   */
  readonly hasUnsavedChanges = computed(() => this.dirtyPaths().length > 0);

  /**
   * Human-readable status of the resolution space.
   */
  readonly statusLabel = computed(() => {
    this.i18n.lang();
    if (this.readOnly()) {
      return this.i18n.t('practicalUi.resolution.statusReadOnly');
    }
    return this.i18n.t(
      this.hasUnsavedChanges()
        ? 'practicalUi.resolution.statusUnsaved'
        : 'practicalUi.resolution.statusSaved',
    );
  });

  /**
   * Whether the current saved snapshot can be submitted.
   */
  readonly canSubmit = computed(
    () =>
      !this.readOnly() &&
      !this.hasUnsavedChanges() &&
      !this.saving() &&
      !this.submitting() &&
      !this.resetting() &&
      this.files().length > 0,
  );

  constructor() {
    effect(() => {
      const files = this.files();
      const active = files.find(file => file.path === this.activePath()) ?? files[0];
      this.activePath.set(active?.path);
    });
  }

  /**
   * Selects a file tab, showing its content from the working copy.
   * @param path path of the file to open
   */
  selectFile(path: string): void {
    this.activePath.set(path);
  }

  /**
   * Merges an editor edit into the working copy and emits the result.
   * @param content current content of the active file
   */
  onContentChange(content: string): void {
    const path = this.activePath();
    if (!path) {
      return;
    }
    this.filesChanged.emit(
      this.files().map(file => (file.path === path ? { path, content } : file)),
    );
  }

  /**
   * Indicates whether a file has changes not yet saved.
   * @param path path of the file
   * @returns whether the file is dirty
   */
  isDirty(path: string): boolean {
    return this.dirtyPaths().includes(path);
  }

  /**
   * Emits the whole working copy for the container to save.
   */
  requestSave(): void {
    if (
      this.readOnly() ||
      this.saving() ||
      this.submitting() ||
      this.resetting() ||
      this.files().length === 0
    ) {
      return;
    }
    this.saveRequested.emit(this.files());
  }

  /**
   * Routes Ctrl+S / Cmd+S through the same explicit save action as the button.
   * @param event document keyboard event
   */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (
      (!event.ctrlKey && !event.metaKey) ||
      event.altKey ||
      event.shiftKey ||
      event.key.toLowerCase() !== 's' ||
      this.readOnly()
    ) {
      return;
    }

    event.preventDefault();
    this.requestSave();
  }

  /**
   * Confirms the entrega from the modal: closes it and emits the whole working
   * copy for the container to submit. When the snapshot is no longer
   * submittable (e.g. a file became unsaved) the dialog stays open and shows why.
   */
  confirmSubmit(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.confirmOpen.set(false);
    this.submitRequested.emit(this.files());
  }

  /**
   * Last path segment of a file, used as its tab label.
   * @param path editor relative path of the file
   * @returns the file name
   */
  basename(path: string): string {
    const segments = path.split('/');
    return segments[segments.length - 1] || path;
  }
}
