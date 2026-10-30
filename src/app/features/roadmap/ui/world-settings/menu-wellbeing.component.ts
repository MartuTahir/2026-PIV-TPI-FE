import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  GenericBadge,
  GenericButtonStyle,
  GenericIcon,
  GenericCard,
  GenericProgress,
  GenericSpinner,
  GenericTabs,
  type GenericTabItem,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { DEFAULT_PET } from '../../../challenges/theoretical-challenges/data-access/student-pet';
import { WellbeingHeroComponent } from '../../../notifications/wellbeing/ui/wellbeing-hero/wellbeing-hero.component';
import { WellbeingTrendComponent } from '../../../notifications/wellbeing/ui/wellbeing-trend/wellbeing-trend.component';
import { MenuPetPreviewComponent } from './menu-pet-preview.component';
import { WellbeingService } from '../../../notifications/wellbeing/data-access/wellbeing.service';
import {
  componentDetailLines,
  componentNameKey,
  contributionLabel,
  formatScore,
  localeOf,
  qualityKey,
  weightPercent,
} from '../../../notifications/wellbeing/data-access/wellbeing.view';

@Component({
  selector: 'app-menu-wellbeing',
  host: { class: 'world-menu-wellbeing' },
  imports: [
    ErrorStateComponent,
    TPipe,
    GenericButtonStyle,
    GenericIcon,
    GenericSpinner,
    GenericTabs,
    GenericBadge,
    GenericCard,
    GenericProgress,
    WellbeingHeroComponent,
    WellbeingTrendComponent,
    MenuPetPreviewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!courseId()) {
      <p>{{ 'worldMenu.noCourse' | t }}</p>
    } @else if (wellbeing.isLoading()) {
      <generic-spinner [label]="'worldMenu.loading' | t" />
    } @else if (wellbeing.error()) {
      <app-error-state
        [title]="'worldMenu.wellbeing' | t"
        [description]="'worldMenu.loadError' | t"
        [retryLabel]="'worldMenu.retry' | t"
        (retry)="wellbeing.reload()"
      />
    } @else if (wellbeing.value(); as value) {
      @if (value.score === null) {
        <p>{{ 'worldMenu.noWellbeing' | t }}</p>
      } @else {
        <generic-tabs #tabs [tabs]="tabsList()" [(activeId)]="selected" />
        <section
          class="world-menu-wellbeing-tabpanel"
          role="tabpanel"
          tabindex="0"
          [id]="tabs.panelId(selected())"
          [attr.aria-labelledby]="tabs.tabId(selected())"
        >
          @switch (selected()) {
            @case ('score') {
              <app-wellbeing-hero
                [data]="value"
                [pet]="fallbackPet"
                [compact]="true"
                [customPet]="true"
              >
                @if (active()) {
                  <app-menu-pet-preview wellbeingPet />
                }
              </app-wellbeing-hero>
            }
            @case ('evolution') {
              <app-wellbeing-trend [evolution]="value.evolution" [compact]="true" />
            }
            @case ('pillars') {
              <div class="world-menu-wellbeing-pillars">
                @for (pillar of pillars(); track pillar.key) {
                  <generic-card padding="sm">
                    <article
                      class="world-menu-wellbeing-pillar"
                      [class.world-menu-pillar-weak]="pillar.key === value.weakest"
                    >
                      <header>
                        <strong>{{ pillar.name }}</strong>
                        <generic-badge size="sm" appearance="outline">
                          {{ 'wellbeing.pillars.weight' | t: { percent: pillar.weight } }}
                        </generic-badge>
                      </header>
                      @if (pillar.excluded) {
                        <p>{{ 'wellbeing.pillars.excluded' | t }}</p>
                      } @else {
                        <span>
                          <strong>{{ pillar.score }}</strong>
                          / 100
                        </span>
                        @if (pillar.note !== null) {
                          <generic-progress
                            size="sm"
                            [value]="pillar.note"
                            [max]="100"
                            [ariaLabel]="pillar.name"
                          />
                        }
                        <ul>
                          @for (line of pillar.details; track line.key) {
                            <li>{{ line.key | t: line.params }}</li>
                          }
                        </ul>
                        @if (pillar.contribution; as contribution) {
                          <span>{{ 'wellbeing.pillars.contribution' | t: contribution }}</span>
                        }
                      }
                    </article>
                  </generic-card>
                } @empty {
                  <p>{{ 'worldMenu.noWellbeing' | t }}</p>
                }
              </div>
            }
            @case ('improvement') {
              <div class="world-menu-improvements">
                @if (improvement(); as item) {
                  <generic-card padding="md">
                    <article class="world-menu-improvement">
                      <h3>{{ item.title || ('wellbeing.feedback.improve' | t) }}</h3>
                      <p>{{ item.text }}</p>
                    </article>
                  </generic-card>
                  @if (value.improvements.length > 1) {
                    <!-- ui-review: GenericPagination collapses edge slots; keep every short recommendation page visible with kit controls as requested. -->
                    <nav
                      class="world-menu-improvement-pager"
                      [attr.aria-label]="'worldMenu.wellbeingTabs.improvement' | t"
                    >
                      <button
                        genericButton
                        variant="quiet"
                        size="sm"
                        type="button"
                        class="world-menu-page-arrow"
                        [disabled]="improvementIndex() === 0"
                        [attr.aria-label]="'worldMenu.wellbeingTabs.previous' | t"
                        (click)="showImprovement(improvementIndex() - 1)"
                      >
                        <generic-icon name="arrow-left" [size]="16" />
                      </button>
                      @for (page of pages(); track page) {
                        <button
                          genericButton
                          variant="quiet"
                          size="sm"
                          type="button"
                          class="world-menu-page-number"
                          [attr.aria-current]="page === improvementIndex() ? 'page' : null"
                          [attr.aria-label]="'worldMenu.wellbeingTabs.page' | t: { page: page + 1 }"
                          (click)="showImprovement(page)"
                        >
                          {{ page + 1 }}
                        </button>
                      }
                      <button
                        genericButton
                        variant="quiet"
                        size="sm"
                        type="button"
                        class="world-menu-page-arrow"
                        [disabled]="improvementIndex() === pages().length - 1"
                        [attr.aria-label]="'worldMenu.wellbeingTabs.next' | t"
                        (click)="showImprovement(improvementIndex() + 1)"
                      >
                        <generic-icon name="arrow-right" [size]="16" />
                      </button>
                    </nav>
                  }
                } @else {
                  <p>{{ 'wellbeing.feedback.emptyImprove' | t }}</p>
                }
              </div>
            }
          }
        </section>
      }
    } @else {
      <p>{{ 'worldMenu.noWellbeing' | t }}</p>
    }
  `,
})
/** Course-scoped wellbeing, created only when this menu section is first visited. */
export class MenuWellbeingComponent {
  readonly courseId = input('');
  readonly active = input(true);
  protected readonly fallbackPet = DEFAULT_PET;
  protected readonly selected = signal('score');
  protected readonly improvementPage = signal(0);
  private readonly i18n = inject(I18nPort);
  private readonly data = inject(WellbeingService);
  protected readonly wellbeing = this.data.getMyWellbeing(() => this.courseId() || undefined);
  protected readonly tabsList = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return ['score', 'evolution', 'pillars', 'improvement'].map(id => ({
      id,
      label: this.i18n.t('worldMenu.wellbeingTabs.' + id),
    }));
  });
  protected readonly pillars = computed(() => {
    const locale = localeOf(this.i18n.lang());
    return (this.wellbeing.value()?.components ?? []).map(pillar => ({
      ...pillar,
      name: this.i18n.t(componentNameKey(pillar.key) ?? pillar.key),
      score: formatScore(pillar.note, locale),
      weight: weightPercent(pillar.weight),
      details: componentDetailLines(
        pillar,
        locale,
        pillar.detail.quality ? this.i18n.t(qualityKey(pillar.detail.quality)!) : null,
      ),
      contribution: contributionLabel(pillar, locale),
    }));
  });
  // Page one complete recommendation at a time; clamp if a refresh returns fewer recommendations.
  protected readonly improvementIndex = computed(() =>
    Math.min(
      this.improvementPage(),
      Math.max(0, (this.wellbeing.value()?.improvements.length ?? 0) - 1),
    ),
  );
  protected readonly improvement = computed(
    () => this.wellbeing.value()?.improvements[this.improvementIndex()] ?? null,
  );
  protected readonly pages = computed(() =>
    Array.from({ length: this.wellbeing.value()?.improvements.length ?? 0 }, (_, page) => page),
  );

  /** Keep recommendation navigation predictable by showing every available page. */
  protected showImprovement(page: number): void {
    if (page >= 0 && page < this.pages().length) this.improvementPage.set(page);
  }

  constructor() {
    effect(() => {
      this.courseId();
      this.selected.set('score');
      this.improvementPage.set(0);
    });
  }
}
