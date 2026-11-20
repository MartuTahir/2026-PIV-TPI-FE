import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericMarkupView,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { NotebookSourceText } from '../../../data-access/notebook.models';

/**
 * "Ver" on an own file: the text read from it, page by page and read-only. It is not the original
 * file, which the backend does not keep, so the modal says so; the text is shown as plain text,
 * never as HTML.
 */
@Component({
  selector: 'app-notebook-source-text-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButton,
    GenericCallout,
    GenericMarkupView,
    GenericModal,
    GenericSpinner,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './notebook-source-text-modal.component.html',
  styleUrl: './notebook-source-text-modal.component.css',
})
export class NotebookSourceTextModalComponent {
  readonly open = model(false);
  readonly text = input<NotebookSourceText | null>(null);
  readonly loading = input(false);
  readonly failed = input(false);

  protected readonly pages = computed(() => this.text()?.pages ?? []);
  /** A single page needs no heading of its own. */
  protected readonly paged = computed(() => this.pages().length > 1);
}
