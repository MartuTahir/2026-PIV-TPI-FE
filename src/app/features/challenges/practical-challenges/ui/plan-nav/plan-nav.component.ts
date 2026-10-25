import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PlanItem } from '../../data-access/plan-items';
import { MATCH_MEDIA } from '../../data-access/viewport.service';

/** Width at and below which the plan is a plain block and has no collapse toggle (see the CSS). */
const NARROW_QUERY = '(width <= 1000px)';

/**
 * Sidebar "Tu plan": the list of evaluations of the rubric with the share each one takes. The host
 * projects what goes above the list (starting point, who grades) and below it (the total). It
 * collapses to a rail of dots; below 1000px it is a plain block and the toggle is hidden.
 */
@Component({
  selector: 'app-plan-nav',
  imports: [GenericButtonStyle, GenericIcon, TPipe],
  template: `
    <nav
      class="nav"
      [class.nav-collapsed]="shut()"
      [attr.aria-label]="'rubricAuthoring.plan.title' | t"
    >
      <div class="head">
        @if (!shut()) {
          <span class="title">{{ 'rubricAuthoring.plan.title' | t }}</span>
        }
        <button
          genericButton
          variant="quiet"
          size="sm"
          type="button"
          class="toggle"
          [attr.aria-label]="
            (shut() ? 'rubricAuthoring.plan.expand' : 'rubricAuthoring.plan.collapse') | t
          "
          [attr.aria-expanded]="!shut()"
          (click)="collapsed.set(!collapsed())"
        >
          <generic-icon [name]="shut() ? 'arrow-right' : 'arrow-left'" [size]="16" />
        </button>
      </div>
      @if (shut()) {
        <span class="dots" aria-hidden="true">
          @for (item of items(); track item.key) {
            <span
              class="dot"
              [attr.data-tone]="item.tone"
              [class.dot-current]="item.key === selected()"
            ></span>
          }
        </span>
      }
      <div class="body" [hidden]="shut()">
        <ng-content select="[planNavTop]" />
        <h3 class="group">{{ groupLabel() }} · {{ weighted() }} · {{ format()(sum()) }} %</h3>
        <ul class="list">
          @for (item of items(); track item.key) {
            <li>
              <button
                genericButton
                variant="quiet"
                type="button"
                #row
                class="row"
                [attr.data-key]="item.key"
                [attr.aria-current]="item.key === selected() ? 'true' : null"
                [attr.data-applicable]="item.applicable"
                (click)="selectItem.emit(item.key)"
              >
                <span class="line">
                  <span class="name">
                    @if (isKey(item)) {
                      {{ item.label | t }}
                    } @else if (item.label) {
                      {{ item.label }}
                    } @else {
                      {{ 'rubricAuthoring.plan.untitled' | t }}
                    }
                  </span>
                  @if (item.share !== null) {
                    <span class="share">{{ format()(item.share) }} %</span>
                  }
                </span>
                @if (item.share !== null) {
                  <span class="bar" aria-hidden="true">
                    <span
                      class="fill"
                      [attr.data-tone]="item.tone"
                      [style.width.%]="item.share"
                    ></span>
                  </span>
                }
                @if (!item.applicable) {
                  <span class="meta">{{ 'rubricAuthoring.plan.notApplicable' | t }}</span>
                }
                @if (item.hasIssues) {
                  <span class="meta meta-flag">
                    <generic-icon name="alert" [size]="14" />
                    {{ 'rubricAuthoring.plan.review' | t }}
                  </span>
                }
              </button>
            </li>
          }
        </ul>
        <ng-content select="[planNavBottom]" />
      </div>
    </nav>
  `,
  styleUrl: './plan-nav.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanNavComponent {
  /** Rows of the plan, in the order they are listed. */
  readonly items = input.required<readonly PlanItem[]>();
  /** Key of the row whose panel is open. */
  readonly selected = input.required<string>();
  /** Already translated name of the group, e.g. "Las corrige el sistema". */
  readonly groupLabel = input.required<string>();
  /** Emits the key of the row the person chose. */
  readonly selectItem = output<string>();

  private readonly i18n = inject(I18nPort);
  /** Writes a percentage with the separators of the active language ("63,64" in Spanish). */
  readonly format = computed(() => {
    const numbers = new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 2 });
    return (value: number): string => numbers.format(value);
  });
  readonly collapsed = signal(false);
  /** Narrow screens have no toggle, so the list is always open there whatever `collapsed` says. */
  private readonly narrow = signal(false);
  readonly shut = computed(() => this.collapsed() && !this.narrow());

  constructor() {
    const query = inject(MATCH_MEDIA)(NARROW_QUERY);
    if (!query) return;
    this.narrow.set(query.matches);
    const update = (): void => this.narrow.set(query.matches);
    query.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
  }
  /** Rows that carry a weight; the instructions row does not count as an evaluation. */
  readonly weighted = computed(() => this.items().filter(item => item.share !== null).length);
  /** Sum of the shares of the group, rounded to the two decimals the weights carry. */
  readonly sum = computed(
    () =>
      Math.round(this.items().reduce((total, item) => total + (item.share ?? 0), 0) * 100) / 100,
  );

  private readonly rowButtons = viewChildren<ElementRef<HTMLElement>>('row');

  /** Moves the keyboard focus to the row of `key`, e.g. after the row that had it went away. */
  focusItem(key: string): void {
    this.rowButtons()
      .find(row => row.nativeElement.dataset['key'] === key)
      ?.nativeElement.focus();
  }

  /** System areas and the instructions row carry a translation key; AI criteria carry free text. */
  isKey(item: PlanItem): boolean {
    return item.family === 'system' || item.key === 'instructions';
  }
}
