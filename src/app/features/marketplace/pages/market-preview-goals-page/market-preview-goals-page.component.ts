import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { GenericItemIcon, GenericPagination } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

import {
  PREVIEW_CLOSED_GOALS,
  PREVIEW_COURSES,
  PREVIEW_GOALS,
  PreviewGoal,
} from '../../data-access/market-preview.models';
import { MarketPreviewGoalCardComponent } from '../../ui/market-preview-goal-card/market-preview-goal-card.component';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';

/** Height of a goal card (with its hint line), the gap between cards and the pager's room. */
const GOAL_CARD_HEIGHT = 200;
const GAP = 8;
const PAGER_SPACE = 56;
/** Height of a closed-goal row and the gap between rows. */
const CLOSED_ROW_HEIGHT = 60;
const CLOSED_GAP = 12;
/** In the narrow column the pager wraps its summary under the page buttons. */
const CLOSED_PAGER_SPACE = 75;

/**
 * Development mock of the course's community goals ("Meta colectiva" proposal): the open goals
 * as wide cards, paged to what fits, and the closed ones beside them. Mock data only.
 */
@Component({
  selector: 'app-market-preview-goals-page',
  imports: [
    GenericItemIcon,
    GenericPagination,
    MarketPreviewGoalCardComponent,
    MarketPreviewHeaderComponent,
    TPipe,
  ],
  template: `
    <div class="goals-page">
      <app-market-preview-header [courseId]="courseId()" section="goals" [balance]="balance()" />

      <div class="body">
        <aside class="closed" aria-labelledby="closed-goals-title">
          <h2 id="closed-goals-title">{{ 'marketplace.preview.goals.closedTitle' | t }}</h2>
          <!-- Measured too: the closed goals that fit, paged, so the column never scrolls. -->
          <div #closedArea class="closed-area">
            <ul>
              @for (goal of closedPage(); track goal.id) {
                <li [title]="goal.name + ' · ' + goal.collected + ' / ' + goal.target">
                  <generic-item-icon [kind]="goal.kind" [size]="28" />
                  <div class="closed-text">
                    <span class="closed-name">{{ goal.name }}</span>
                    <span class="closed-meta">
                      <b [class]="goal.reached ? 'ok' : 'ko'">
                        {{
                          (goal.reached
                            ? 'marketplace.preview.goals.reached'
                            : 'marketplace.preview.goals.missed'
                          ) | t
                        }}
                      </b>
                      · {{ 'marketplace.preview.goals.daysAgo' | t: { n: goal.closedDaysAgo } }}
                    </span>
                  </div>
                </li>
              }
            </ul>
            @if (closedGoals.length > closedSize()) {
              <generic-pagination
                [page]="closedCurrent()"
                [pageSize]="closedSize()"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="closedGoals.length"
                [noun]="'marketplace.preview.goals.noun' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
                [navLabel]="'marketplace.preview.goals.closedNav' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                (pageChange)="closedPageIndex.set($event)"
              />
            }
          </div>
        </aside>

        <section class="open" aria-labelledby="open-goals-title">
          <h2 id="open-goals-title" class="tpi-sr-only">
            {{ 'marketplace.preview.goals.openTitle' | t }}
          </h2>
          <!-- Measured: as many goals per page as fit, the pager right below them. -->
          <div #goalsArea class="area">
            @for (goal of pageGoals(); track goal.id) {
              <app-market-preview-goal-card
                [goal]="goal"
                [balance]="balance()"
                (contribute)="contribute(goal, $event)"
              />
            }
            @if (goals().length > pageSize()) {
              <generic-pagination
                [page]="currentPage()"
                [pageSize]="pageSize()"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="goals().length"
                [noun]="'marketplace.preview.goals.noun' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
                [navLabel]="'common.pagination.nav' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                (pageChange)="page.set($event)"
              />
            }
          </div>
        </section>
      </div>
    </div>
  `,
  styleUrl: './market-preview-goals-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewGoalsPageComponent {
  /** Route param: the course whose goals these are. */
  readonly courseId = input<string>(PREVIEW_COURSES[0].id);

  protected readonly closedGoals = PREVIEW_CLOSED_GOALS;
  protected readonly noPageSizeChoices: number[] = [];
  protected readonly page = signal(0);
  private readonly goalsArea = viewChild<ElementRef<HTMLElement>>('goalsArea');
  private readonly areaHeight = signal(0);
  private readonly closedArea = viewChild<ElementRef<HTMLElement>>('closedArea');
  private readonly closedHeight = signal(0);
  protected readonly closedPageIndex = signal(0);

  /** Closed goals that fit their column, keeping room for its pager. At least one. */
  protected readonly closedSize = computed(() =>
    Math.max(
      1,
      Math.floor(
        (this.closedHeight() - CLOSED_PAGER_SPACE + CLOSED_GAP) / (CLOSED_ROW_HEIGHT + CLOSED_GAP),
      ),
    ),
  );
  protected readonly closedCurrent = computed(() =>
    Math.min(
      this.closedPageIndex(),
      Math.max(0, Math.ceil(this.closedGoals.length / this.closedSize()) - 1),
    ),
  );
  protected readonly closedPage = computed(() => {
    const start = this.closedCurrent() * this.closedSize();
    return this.closedGoals.slice(start, start + this.closedSize());
  });

  /** Goals that fit the measured area, keeping room for the pager. At least one. */
  protected readonly pageSize = computed(() =>
    Math.max(1, Math.floor((this.areaHeight() - PAGER_SPACE + GAP) / (GOAL_CARD_HEIGHT + GAP))),
  );
  protected readonly currentPage = computed(() =>
    Math.min(this.page(), Math.max(0, Math.ceil(this.goals().length / this.pageSize()) - 1)),
  );
  protected readonly goals = signal<readonly PreviewGoal[]>(PREVIEW_GOALS);
  private readonly spent = signal(0);

  private readonly course = computed(
    () => PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0],
  );
  protected readonly balance = computed(() => this.course().balance - this.spent());
  protected readonly pageGoals = computed(() => {
    const start = this.currentPage() * this.pageSize();
    return this.goals().slice(start, start + this.pageSize());
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const closed = this.closedArea()?.nativeElement;
      if (closed) {
        const closedObserver = new ResizeObserver(([entry]) =>
          this.closedHeight.set(entry.contentRect.height),
        );
        closedObserver.observe(closed);
        destroyRef.onDestroy(() => closedObserver.disconnect());
      }
      const element = this.goalsArea()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) =>
        this.areaHeight.set(entry.contentRect.height),
      );
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Another course starts over with its own coins and the same mock goals.
    effect(() => {
      this.courseId();
      this.spent.set(0);
      this.goals.set(PREVIEW_GOALS);
      this.page.set(0);
    });
  }

  /** The card already checked the amount against the rules and the balance. */
  protected contribute(goal: PreviewGoal, amount: number): void {
    this.spent.update(spent => spent + amount);
    this.goals.update(goals =>
      goals.map(current =>
        current.id === goal.id
          ? {
              ...current,
              collected: current.collected + amount,
              myContribution: current.myContribution + amount,
              contributors: current.contributors + (current.myContribution === 0 ? 1 : 0),
            }
          : current,
      ),
    );
  }
}
