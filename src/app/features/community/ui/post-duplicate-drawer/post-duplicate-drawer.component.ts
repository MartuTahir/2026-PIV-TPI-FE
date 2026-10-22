import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericRadioGroup,
  GenericSearchField,
  GenericSpinner,
  GenericTextarea,
  type GenericRadioOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { MAX_MODERATION_REASON_LENGTH, type FeedItem } from '../../data-access/community.models';

/** Milliseconds the moderator stops typing before the search runs. */
export const DUPLICATE_SEARCH_DEBOUNCE_MS = 300;

/** Fewest characters worth searching for. */
export const DUPLICATE_SEARCH_MIN_LENGTH = 2;

/** What the moderator picked: the original question and why the other one repeats it. */
export interface DuplicateSelection {
  readonly canonicalPostId: string;
  readonly reason: string;
}

/**
 * Side drawer that marks a question as a duplicate: a search over the cohort's questions,
 * the original picked from the results, and the mandatory reason. It debounces the typing and
 * emits the query; the host runs the search, sends the action and closes the drawer.
 */
@Component({
  selector: 'app-community-post-duplicate-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButtonStyle,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericRadioGroup,
    GenericSearchField,
    GenericSpinner,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (openChange)="open.set($event)"
      (closed)="closed.emit()"
      side="right"
      [title]="'community.duplicate.title' | t"
      [subtitle]="'community.duplicate.subtitle' | t"
      [closeLabel]="'community.duplicate.closeLabel' | t"
    >
      <form class="duplicate" novalidate (submit)="$event.preventDefault()">
        @if (errorKey(); as key) {
          <generic-callout tone="danger" [live]="true">{{ key | t }}</generic-callout>
        }

        <generic-search-field
          [label]="'community.duplicate.searchLabel' | t"
          [placeholder]="'community.duplicate.searchPlaceholder' | t"
          [clearLabel]="'community.duplicate.searchClear' | t"
          [disabled]="submitting()"
          [(value)]="query"
        />

        <div class="duplicate-results" aria-live="polite">
          @if (searching()) {
            <generic-spinner size="sm" [label]="'community.duplicate.searching' | t" />
          } @else if (searchFailed()) {
            <generic-callout tone="danger">
              {{ 'community.duplicate.searchError' | t }}
            </generic-callout>
          } @else if (!canSearch()) {
            <p class="duplicate-hint">{{ 'community.duplicate.searchHint' | t }}</p>
          } @else if (results().length === 0) {
            <generic-empty-state
              [title]="'community.duplicate.noResults.title' | t"
              [description]="'community.duplicate.noResults.description' | t"
            />
          }
        </div>

        @if (!searching() && !searchFailed() && results().length > 0) {
          <generic-radio-group
            name="duplicate-original"
            [label]="'community.duplicate.originalLabel' | t"
            [options]="options()"
            [error]="originalError()"
            [(value)]="selected"
          />
        }

        <generic-textarea
          [label]="'community.duplicate.reasonLabel' | t"
          [hint]="'community.duplicate.reasonHint' | t"
          [required]="true"
          [maxLength]="maxReasonLength"
          [showCount]="true"
          [rows]="3"
          [disabled]="submitting()"
          [error]="reasonError()"
          [(value)]="reason"
        />
      </form>

      <div footer class="duplicate-actions">
        <button genericButton type="button" variant="secondary" (click)="open.set(false)">
          {{ 'community.duplicate.cancel' | t }}
        </button>
        <button
          genericButton
          type="button"
          variant="primary"
          [disabled]="submitting()"
          (click)="confirm()"
        >
          {{ (submitting() ? 'community.duplicate.submitting' : 'community.duplicate.submit') | t }}
        </button>
      </div>
    </generic-drawer>
  `,
  styleUrl: './post-duplicate-drawer.component.css',
})
export class PostDuplicateDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the drawer is on screen. */
  readonly open = model(false);

  /** Questions the last search found, without the one being marked. */
  readonly results = input<FeedItem[]>([]);

  /** Whether a search is running. */
  readonly searching = input(false);

  /** Whether the last search failed. */
  readonly searchFailed = input(false);

  /** Whether the action is being sent. */
  readonly submitting = input(false);

  /** i18n key of a failure the backend answered, or `null`. */
  readonly errorKey = input<string | null>(null);

  /** The moderator typed; the query is already trimmed and debounced (`''` when cleared). */
  readonly searched = output<string>();

  /** The moderator confirmed the original and the reason. */
  readonly confirmed = output<DuplicateSelection>();

  /** The drawer was dismissed (cancel, Esc, backdrop or close button). */
  readonly closed = output<void>();

  protected readonly maxReasonLength = MAX_MODERATION_REASON_LENGTH;
  protected readonly query = signal('');
  protected readonly selected = signal<string | undefined>(undefined);
  protected readonly reason = signal('');

  /** Set on the first confirm; from then on the errors follow what is in the form. */
  private readonly attempted = signal(false);

  /** Whether the query is long enough for the host to have searched. */
  protected readonly canSearch = computed(
    () => this.query().trim().length >= DUPLICATE_SEARCH_MIN_LENGTH,
  );

  protected readonly options = computed<GenericRadioOption[]>(() =>
    this.results().map(item => ({
      value: item.id,
      label: item.title,
      description: this.message('community.duplicate.resultMeta', {
        author: item.author.displayName ?? '',
        count: String(item.answersCount),
      }),
    })),
  );

  protected readonly originalError = computed(() =>
    this.attempted() && !this.selected()
      ? this.message('community.duplicate.originalRequired')
      : '',
  );

  protected readonly reasonError = computed(() =>
    this.attempted() && !this.reason().trim()
      ? this.message('community.duplicate.reasonRequired')
      : '',
  );

  constructor() {
    // Typing restarts the timer, so only the pause after the last key reaches the host.
    let lastEmitted = '';
    effect(onCleanup => {
      const text = this.query().trim();
      const query = text.length >= DUPLICATE_SEARCH_MIN_LENGTH ? text : '';
      const timer = setTimeout(() => {
        if (query === lastEmitted) return;
        lastEmitted = query;
        this.searched.emit(query);
      }, DUPLICATE_SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
    // A closed drawer starts the next question from an empty form.
    effect(() => {
      if (!this.open()) untracked(() => this.reset());
    });
    // A pick that no longer appears in the results (new search) is not a pick.
    effect(() => {
      const ids = this.results().map(item => item.id);
      const current = untracked(() => this.selected());
      if (current && !ids.includes(current)) untracked(() => this.selected.set(undefined));
    });
  }

  /** Validates the form and hands the selection to the host. */
  protected confirm(): void {
    this.attempted.set(true);
    const canonicalPostId = this.selected();
    if (!canonicalPostId || this.reasonError()) return;
    this.confirmed.emit({ canonicalPostId, reason: this.reason().trim() });
  }

  private reset(): void {
    this.attempted.set(false);
    this.query.set('');
    this.selected.set(undefined);
    this.reason.set('');
  }

  /** Translates with the active language as the reactivity anchor of the computed. */
  private message(key: string, params?: Record<string, string>): string {
    this.i18n.lang();
    return this.i18n.t(key, params);
  }
}
