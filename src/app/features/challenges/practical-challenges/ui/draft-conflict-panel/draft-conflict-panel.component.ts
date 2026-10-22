import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { diffFiles } from '../../data-access/workspace-draft.store';
import { WorkspaceDiffViewerComponent } from '../workspace-diff-viewer/workspace-diff-viewer.component';

/**
 * Inline panel shown in place of the editor when a local draft differs from the saved version on
 * resume. It states the difference explicitly and lets the student keep the draft or discard it,
 * without ever overwriting the saved version silently.
 *
 * It is inline instead of a modal because it appears as the page loads: the editor is simply not
 * shown until the student decides, so nothing can be edited from a version they did not choose.
 *
 * Presentational: the page asks for confirmation before discarding, because the draft is lost.
 */
@Component({
  selector: 'app-draft-conflict-panel',
  imports: [GenericButton, GenericCallout, TPipe, WorkspaceDiffViewerComponent],
  template: `
    <section class="draft-conflict" [attr.aria-label]="'practicalUi.draftConflict.title' | t">
      <generic-callout tone="warning" [title]="'practicalUi.draftConflict.title' | t">
        <p class="draft-conflict__text">{{ 'practicalUi.draftConflict.subtitle' | t }}</p>
        <p class="draft-conflict__text">{{ 'practicalUi.draftConflict.lead' | t }}</p>
      </generic-callout>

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

      <div class="draft-conflict__actions">
        <generic-button variant="primary" size="sm" (click)="keep.emit()">
          {{ 'practicalUi.draftConflict.keep' | t }}
        </generic-button>
        <generic-button variant="danger" size="sm" (click)="discard.emit()">
          {{ 'practicalUi.draftConflict.discard' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .draft-conflict {
        display: grid;
        gap: var(--space-4);
      }

      .draft-conflict__text {
        margin: 0;
      }

      .draft-conflict__summary {
        display: grid;
        gap: var(--space-1);
        margin: 0;
        padding-left: var(--space-5);
      }

      .draft-conflict__item {
        display: flex;
        gap: var(--space-2);
        align-items: baseline;
      }

      .draft-conflict__path {
        word-break: break-all;
      }

      .draft-conflict__kind {
        font-size: var(--fs-micro);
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
        flex-wrap: wrap;
        gap: var(--space-2);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftConflictPanelComponent {
  protected readonly i18n = inject(I18nPort);

  /** Files of the saved version. */
  readonly original = input<readonly WorkspaceFileDto[]>([]);

  /** Files of the local draft. */
  readonly modified = input<readonly WorkspaceFileDto[]>([]);

  /** Monaco language identifier of the compared code. */
  readonly language = input('plaintext');

  /** Emitted when the student chooses to continue with the local draft. */
  readonly keep = output<void>();

  /** Emitted when the student asks to discard the local draft; the page confirms it first. */
  readonly discard = output<void>();

  /** Differences between the saved version and the draft, for the summary. */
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
