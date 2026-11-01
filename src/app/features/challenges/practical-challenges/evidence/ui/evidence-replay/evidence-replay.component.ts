import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  CodeReplayPage,
  EVIDENCE_REPLAY_PAGE_SIZE,
  ReplayEntry,
  evidenceReplayEndpoint,
  replayEntries,
} from '../../data-access/evidence-integrity';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';

/**
 * Walks through the changes of the code of an attempt, one step at a time: the time bar is the list of
 * steps, each naming its file, and the code shown is the whole file after the selected step. A step whose
 * recorded text was cut at the agent limit is marked "partial" in words, so an incomplete file is never
 * presented as complete. Pages load on demand because each step can carry a whole file.
 */
@Component({
  selector: 'app-evidence-replay',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="replay__head">
      <h3>{{ 'evidencePanel.integrity.replay.title' | t }}</h3>
    </header>
    <p class="replay__note" role="note">{{ 'evidencePanel.integrity.replay.note' | t }}</p>
    @if (failed() && entries().length === 0) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.loadError.title' | t"
        [description]="'evidencePanel.integrity.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="loadMore()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (loading() && entries().length === 0) {
      <generic-skeleton variant="text" [lines]="4" />
    } @else if (entries().length === 0) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.replay.empty.title' | t"
        [description]="'evidencePanel.integrity.replay.empty.description' | t"
      />
    } @else {
      <nav class="replay__bar" [attr.aria-label]="'evidencePanel.integrity.replay.barLabel' | t">
        <ol class="replay__steps">
          @for (entry of entries(); track entry.eventId; let index = $index) {
            <li>
              <generic-button
                variant="quiet"
                size="sm"
                [attr.aria-current]="index === selected() ? 'step' : null"
                [attr.aria-label]="stepLabel(entry, index)"
                (click)="select(index)"
              >
                {{ index + 1 }}{{ entry.partial ? '*' : '' }}
              </generic-button>
            </li>
          }
        </ol>
        <p class="replay__counter" role="status" aria-live="polite">
          {{
            'evidencePanel.integrity.replay.counter'
              | t: { current: selected() + 1, loaded: entries().length, total: total() }
          }}
        </p>
        <div class="replay__nav">
          <generic-button
            variant="secondary"
            size="sm"
            [disabled]="selected() === 0"
            (click)="select(selected() - 1)"
          >
            {{ 'evidencePanel.integrity.replay.previous' | t }}
          </generic-button>
          <generic-button
            variant="secondary"
            size="sm"
            [disabled]="selected() >= entries().length - 1"
            (click)="select(selected() + 1)"
          >
            {{ 'evidencePanel.integrity.replay.next' | t }}
          </generic-button>
          @if (hasMore()) {
            <generic-button variant="ghost" size="sm" [disabled]="loading()" (click)="loadMore()">
              {{ 'evidencePanel.integrity.replay.loadMore' | t }}
            </generic-button>
          }
        </div>
      </nav>
      @if (failed()) {
        <generic-callout tone="warning">
          {{ 'evidencePanel.integrity.replay.pageFailed' | t }}
        </generic-callout>
      }
      @if (current(); as step) {
        <section class="replay__step" aria-live="polite">
          <p class="replay__meta">
            {{ stepLabel(step, selected()) }}
            @if (step.partial) {
              <generic-badge tone="neutral">
                {{ 'evidencePanel.integrity.replay.partial' | t }}
              </generic-badge>
            }
          </p>
          @if (step.erased) {
            <p>{{ 'evidencePanel.integrity.replay.erased' | t }}</p>
          } @else if (step.content === null) {
            <p>{{ 'evidencePanel.integrity.replay.noContent' | t }}</p>
          } @else {
            <generic-code-block [code]="step.content" [filename]="step.path" />
          }
          @if (step.partial && !step.erased) {
            <p class="replay__partial">{{ 'evidencePanel.integrity.replay.partialNote' | t }}</p>
          }
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .replay__head h3 {
      margin: 0;
    }
    .replay__note,
    .replay__partial,
    .replay__counter {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .replay__bar {
      display: grid;
      gap: var(--space-2);
    }
    .replay__steps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .replay__nav {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .replay__step {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .replay__meta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      align-items: center;
      margin: 0;
    }
  `,
})
export class EvidenceReplayComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** The attempt whose changes are replayed. */
  readonly attemptId = input.required<string>();

  private readonly pages = signal<readonly CodeReplayPage[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly selected = signal(0);

  readonly entries = computed(() => replayEntries(this.pages()));
  readonly current = computed<ReplayEntry | undefined>(() => this.entries()[this.selected()]);
  private readonly nextCursor = computed(() => {
    const pages = this.pages();
    return pages.length === 0 ? undefined : pages[pages.length - 1].nextCursor;
  });
  readonly hasMore = computed(() => {
    const cursor = this.nextCursor();
    return cursor !== undefined && cursor !== null;
  });
  readonly total = computed(() => this.pages()[0]?.totalSteps ?? 0);

  constructor() {
    effect(() => {
      this.attemptId();
      untracked(() => {
        this.pages.set([]);
        this.selected.set(0);
        this.failed.set(false);
        this.loadMore();
      });
    });
  }

  /** Loads the first page, or the one after the last loaded; a failed load can be retried. */
  loadMore(): void {
    if (this.loading()) return;
    const cursor = this.nextCursor();
    if (cursor === null) return;
    this.loading.set(true);
    this.failed.set(false);
    this.http
      .get<CodeReplayPage>(evidenceReplayEndpoint(this.attemptId()), {
        params: {
          limit: EVIDENCE_REPLAY_PAGE_SIZE,
          ...(cursor === undefined ? {} : { cursor }),
        },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          this.pages.update(pages => [...pages, page]);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  select(index: number): void {
    const last = this.entries().length - 1;
    this.selected.set(Math.min(Math.max(0, index), Math.max(0, last)));
  }

  /** "Step 3: Main.java, 10:02:11 (MODIFY)", read by screen readers and shown above the code. */
  stepLabel(entry: ReplayEntry, index: number): string {
    return this.i18n.t('evidencePanel.integrity.replay.step', {
      index: index + 1,
      file: entry.path,
      time: formatEvidenceTimestamp(entry.at, this.i18n.locale()),
      op: entry.op ?? '',
    });
  }
}
