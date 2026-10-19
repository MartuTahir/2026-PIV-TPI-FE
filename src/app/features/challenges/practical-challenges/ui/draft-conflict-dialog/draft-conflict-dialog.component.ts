import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { diffFiles } from '../../data-access/workspace-draft.store';
import { WorkspaceDiffViewerComponent } from '../workspace-diff-viewer/workspace-diff-viewer.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/**
 * Presentational dialog shown when a local draft differs from the saved
 * version on resume. It states the difference explicitly and lets the student
 * keep the draft or discard it, without ever overwriting the saved version
 * silently.
 */
@Component({
  selector: 'app-draft-conflict-dialog',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericModal,
    TPipe,
    WorkspaceDiffViewerComponent,
  ],
  template: `
    <generic-modal
      [open]="open()"
      (openChange)="open.set($event)"
      [title]="'practicalUi.draftConflict.title' | t"
      [subtitle]="'practicalUi.draftConflict.subtitle' | t"
      size="xl"
      [dismissable]="false"
    >
      <p class="draft-conflict__lead">{{ 'practicalUi.draftConflict.lead' | t }}</p>

      <ul class="draft-conflict__summary">
        @for (change of changes(); track change.path) {
          <li class="draft-conflict__item draft-conflict__item--{{ change.kind }}">
            <span class="draft-conflict__path">{{ change.path }}</span>
            <span class="draft-conflict__kind">{{ kindLabel(change.kind) }}</span>
          </li>
        }
      </ul>

      <app-workspace-diff-viewer
        [original]="original()"
        [modified]="modified()"
        [language]="language()"
      />

      <div footer class="draft-conflict__actions">
        <generic-button variant="ghost" size="sm" (click)="discard.emit()">
          {{ 'practicalUi.draftConflict.discard' | t }}
        </generic-button>
        <generic-button variant="primary" size="sm" (click)="keep.emit()">
          {{ 'practicalUi.draftConflict.keep' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .draft-conflict__lead {
        margin: 0 0 0.75rem;
      }

      .draft-conflict__summary {
        display: grid;
        gap: 0.25rem;
        margin: 0 0 1rem;
        padding-left: 1.25rem;
      }

      .draft-conflict__item {
        display: flex;
        gap: 0.5rem;
        align-items: baseline;
      }

      .draft-conflict__path {
        word-break: break-all;
      }

      .draft-conflict__kind {
        font-size: 0.6875rem;
        text-transform: uppercase;
        letter-spacing: 0.02em;
      }

      .draft-conflict__item--modified .draft-conflict__kind {
        color: var(--tpi-warning);
      }

      .draft-conflict__item--added .draft-conflict__kind {
        color: var(--tpi-success);
      }

      .draft-conflict__item--removed .draft-conflict__kind {
        color: var(--tpi-danger);
      }

      .draft-conflict__actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftConflictDialogComponent {
  protected readonly i18n = inject(I18nPort);

  /**
   * Whether the dialog is open. It is always open while the conflict exists.
   */
  readonly open = model(false);

  /**
   * Files of the saved version.
   */
  readonly original = input<readonly WorkspaceFileDto[]>([]);

  /**
   * Files of the local draft.
   */
  readonly modified = input<readonly WorkspaceFileDto[]>([]);

  /**
   * Monaco language identifier of the compared code.
   */
  readonly language = input('plaintext');

  /**
   * Emitted when the student chooses to continue with the local draft.
   */
  readonly keep = output<void>();

  /**
   * Emitted when the student chooses to discard the local draft.
   */
  readonly discard = output<void>();

  /**
   * Differences between the saved version and the draft, for the summary.
   */
  readonly changes = computed(() => diffFiles(this.original(), this.modified()));

  /**
   * Human-readable label of a difference kind.
   * @param kind kind of difference
   * @returns the localized label
   */
  kindLabel(kind: 'modified' | 'added' | 'removed'): string {
    this.i18n.lang();
    return this.i18n.t(`practicalUi.diffKind.${kind}`);
  }
}
