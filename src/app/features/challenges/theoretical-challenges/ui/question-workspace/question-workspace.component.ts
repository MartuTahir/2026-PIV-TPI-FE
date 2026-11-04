import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { GenericDrawer, GenericPagination } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { TheoryItemType } from '../../data-access/theory-bank.models';
import {
  QUESTION_TYPE_PAGE_SIZE,
  QuestionTypeChoice,
  QuestionTypePickerComponent,
} from '../question-type-picker/question-type-picker.component';

/**
 * Where a question is written (HU122), the same in the quiz and in the bank. It opens like any
 * drawer of the platform, over the page that stays blurred behind: the panel on the right lists
 * the types, and once one is chosen the form shows on the left, in a card that starts at the
 * first type and ends at the last one. The page puts the form in `[editor]` and its actions in
 * `[editorActions]`; it keeps one form per type so switching never loses what was written.
 */
@Component({
  selector: 'app-question-workspace',
  // OverlayFocusDirective is not named in the template: its selector takes the <generic-drawer>
  // below by itself, and check-overlay-focus-coverage fails the build when the import is missing.
  imports: [
    GenericDrawer,
    GenericPagination,
    OverlayFocusDirective,
    QuestionTypePickerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-drawer
      class="workspace"
      side="right"
      size="xl"
      [open]="open()"
      [ariaLabel]="title()"
      [closeLabel]="closeLabel()"
      (closed)="closed.emit()"
    >
      <div class="workspace-grid">
        <div class="panel-surface" aria-hidden="true"></div>
        <div class="types-panel">
          <header class="types-head">
            <h2>{{ title() }}</h2>
            @if (subtitle()) {
              <p>{{ subtitle() }}</p>
            }
          </header>
          <div class="types-body">
            <app-question-type-picker
              class="types-list"
              [label]="typesLabel()"
              [choices]="choices()"
              [value]="value()"
              [locked]="locked()"
              [(page)]="page"
              (picked)="picked.emit($event)"
            />
            @if (choices().length > pageSize) {
              <!-- ui-kit#223: the pager cannot hide its summary yet. -->
              <generic-pagination
                class="types-pager"
                [(page)]="page"
                [pageSize]="pageSize"
                [pageSizeOptions]="[]"
                [total]="choices().length"
                [noun]="typesNoun()"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
                [navLabel]="'common.pagination.nav' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
              />
            }
          </div>
        </div>
        @if (value()) {
          <section class="editor-card" [attr.aria-label]="editorLabel()">
            <div class="editor-body">
              <ng-content select="[editor]" />
            </div>
            <footer class="editor-foot">
              <ng-content select="[editorActions]" />
            </footer>
          </section>
        }
      </div>
    </generic-drawer>
  `,
  styles: `
    /*
     * ui-kit#223: the drawer has no size that leaves room for a form beside its panel.
     * TODO(ui-kit#223): these ::ng-deep rules lean on the kit's inner classes (.panel,
     * .tpi-drawer-body, .tpi-pager-summary); drop them when the kit ships a full-width drawer
     * and a pager without summary, and check them on every kit upgrade.
     */
    .workspace ::ng-deep .panel.side-right.size-xl {
      width: 100vw;
      background: transparent;
      border: 0;
    }

    .workspace ::ng-deep .tpi-drawer-body {
      padding: 0;
    }

    /*
     * One grid for the whole screen: the panel of types on the right, and the form on the left
     * in the same row as the list, so it starts at the first type and ends at the last one.
     */
    .workspace-grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 36rem;

      /*
       * The row is never shorter than the form: with a plain auto row a form taller than the window
       * would overflow on both sides once it is centered, and its top could not be scrolled to.
       */
      grid-template-rows: minmax(min-content, 1fr);
      column-gap: 2rem;

      /* Nothing scrolls inside the card: when the form is taller than the window, the page does. */
      overflow-y: auto;
      row-gap: var(--space-4);
      padding: var(--space-5) var(--space-5) var(--space-5) 4rem;
    }

    /* The panel of types keeps the drawer look: its own surface from top to bottom. */
    .panel-surface {
      grid-column: 2;
      grid-row: 1 / -1;
      margin: calc(-1 * var(--space-5));
      border-left: var(--border-width) solid var(--border-subtle);
      background: var(--bg-surface);
    }

    /*
     * The panel of types stays as tall as the window and follows it while the page scrolls under a
     * long form: the title on top, and the list with its pager in the middle of what is left.
     */
    .types-panel {
      grid-column: 2;
      grid-row: 1;
      position: sticky;
      top: 0;
      align-self: start;
      height: calc(100dvh - 2 * var(--space-5));
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      min-height: 0;
    }

    .types-head {
      flex: none;
      padding-right: 2.5rem;
    }

    .types-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--space-4);
    }

    .types-head h2 {
      margin: 0;
      font-size: var(--fs-title-2);
    }

    .types-head p {
      margin: var(--space-1) 0 0;
      font-size: var(--fs-ui);
      color: var(--text-secondary);
    }

    /* The list gives way first when the window is short; the pager always stays below it. */
    .types-list {
      flex: 0 1 auto;
      min-height: 0;
    }

    .types-pager {
      flex: none;
    }

    .types-pager ::ng-deep .tpi-pager-summary {
      display: none;
    }

    .editor-card {
      grid-column: 1;
      grid-row: 1;

      /*
       * As tall as its form: a short form leaves no empty card and sits in the middle of the
       * panel of types (the row is at least as tall as the window); a long one grows the page.
       */
      align-self: center;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-5);
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface);
      animation: editor-in var(--duration-base) ease-out;
    }

    @keyframes editor-in {
      from {
        opacity: 0;
        transform: translateX(1rem);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .editor-card {
        animation: none;
      }
    }

    /*
     * The answer column always keeps the room of its scrollbar; the body takes that room from
     * the padding of the card, so the rows still end where the footer does.
     */
    .editor-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .editor-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: var(--border-width) solid var(--border-subtle);
    }

    /* A narrow screen stacks the form under the list instead of squeezing both. */
    @media (width <= 64rem) {
      .workspace-grid {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto minmax(min-content, 1fr);
        padding: var(--space-4);
        overflow-y: auto;
      }

      .panel-surface {
        display: none;
      }

      /* Stacked, the panel is a plain block: no sticky, no window height, no inner scroll. */
      .types-panel {
        position: static;
        height: auto;
      }

      .types-body {
        justify-content: flex-start;
      }

      .types-list {
        flex: none;
      }

      .types-panel,
      .editor-card {
        grid-column: 1;
      }

      .editor-card {
        grid-row: 2;
        align-self: start;
      }

      /* Stacked, the answer does not scroll on its own, so it keeps no room for a scrollbar. */
      .editor-body {
        margin-right: 0;
      }
    }
  `,
})
export class QuestionWorkspaceComponent {
  readonly pageSize = QUESTION_TYPE_PAGE_SIZE;

  readonly open = input(false);
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly closeLabel = input('');
  /** Accessible name of the list of types and plural noun of its pager. */
  readonly typesLabel = input('');
  readonly typesNoun = input('');
  /** Accessible name of the card with the form. */
  readonly editorLabel = input('');
  readonly choices = input.required<readonly QuestionTypeChoice[]>();
  /** The type being written; the form shows only once there is one. */
  readonly value = input<TheoryItemType | null>(null);
  /** An existing question keeps its type: the other types cannot be picked. */
  readonly locked = input(false);
  readonly picked = output<TheoryItemType>();
  readonly closed = output<void>();

  readonly page = signal(0);
}
