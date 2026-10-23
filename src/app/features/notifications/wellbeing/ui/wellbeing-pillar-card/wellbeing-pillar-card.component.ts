import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import type { WellbeingComponent } from '../../data-access/wellbeing.models';
import {
  componentDetailLines,
  componentIcon,
  componentNameKey,
  componentTone,
  contributionLabel,
  formatScore,
  localeOf,
  qualityKey,
  weightPercent,
} from '../../data-access/wellbeing.view';

/** One of the four wellbeing pillars. */
@Component({
  selector: 'app-wellbeing-pillar-card',
  standalone: true,
  imports: [GenericBadge, GenericCard, GenericIcon, GenericProgress, TPipe],
  template: `
    <generic-card padding="md" class="pillar-card" [class.pillar-card--weak]="weak()">
      <article class="pillar">
        <header class="pillar__head">
          <span class="pillar__icon" [attr.data-tone]="tone()" aria-hidden="true">
            <generic-icon [name]="icon()" [size]="17" />
          </span>

          <div class="pillar__title">
            <h3 class="pillar__name">{{ nameLabel() }}</h3>
          </div>

          <div class="pillar__meta">
            <generic-badge tone="neutral" appearance="outline" size="sm">
              {{ 'wellbeing.pillars.weight' | t: { percent: weight() } }}
            </generic-badge>
            @if (weak()) {
              <generic-badge tone="gold" appearance="soft" size="sm">
                {{ 'wellbeing.pillars.weak' | t }}
              </generic-badge>
            }
          </div>
        </header>

        @if (component().excluded) {
          <div class="pillar__excluded">
            <strong>{{ 'wellbeing.pillars.excluded' | t }}</strong>
            <p>{{ 'wellbeing.pillars.excludedHint' | t }}</p>
          </div>
        } @else {
          <div class="pillar__score">
            <span class="pillar__note">{{ noteLabel() }}</span>
            <span class="pillar__out">/ 100</span>
          </div>

          <generic-progress
            size="sm"
            [value]="note()"
            [max]="100"
            [tone]="progressTone()"
            [label]="nameLabel()"
          />

          @if (detailLines().length > 0) {
            <ul class="pillar__details">
              @for (line of detailLines(); track line.key) {
                <li>{{ line.key | t: line.params }}</li>
              }
            </ul>
          }

          @if (contribution(); as realContribution) {
            <p class="pillar__contribution">
              {{ 'wellbeing.pillars.contribution' | t: realContribution }}
            </p>
          }
        }
      </article>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .pillar-card {
      height: 100%;
    }

    .pillar-card--weak {
      outline: 2px solid var(--tpi-warning);
      outline-offset: 2px;
    }

    .pillar {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
      height: 100%;
      min-width: 0;
    }

    .pillar__head {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 0.6rem;
    }

    .pillar__icon {
      display: grid;
      place-items: center;
      width: 2.15rem;
      height: 2.15rem;
      border-radius: 0.7rem;
      color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 14%, transparent);
    }

    .pillar__icon[data-tone='success'] {
      color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 15%, transparent);
    }

    .pillar__icon[data-tone='secondary'] {
      color: var(--tpi-secondary);
      background: color-mix(in srgb, var(--tpi-secondary) 15%, transparent);
    }

    .pillar__icon[data-tone='danger'] {
      color: var(--tpi-danger);
      background: color-mix(in srgb, var(--tpi-danger) 15%, transparent);
    }

    .pillar__title {
      min-width: 0;
    }

    .pillar__name {
      margin: 0;
      color: var(--tpi-text);
      font-size: 0.9rem;
      font-weight: 700;
      line-height: 1.25;
    }

    .pillar__meta {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.3rem;
    }

    .pillar__score {
      display: flex;
      align-items: baseline;
      gap: 0.15rem;
      margin-top: auto;
    }

    .pillar__note {
      color: var(--tpi-text);
      font-family: var(--font-display, var(--font-ui));
      font-size: clamp(2rem, 3.4vw, 2.8rem);
      font-weight: 800;
      line-height: 1;
    }

    .pillar__out {
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .pillar__details {
      display: grid;
      gap: 0.15rem;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--tpi-text-secondary);
      font-size: 0.78rem;
    }

    .pillar__contribution {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.72rem;
      font-weight: 600;
    }

    .pillar__excluded {
      display: grid;
      gap: 0.25rem;
      margin-top: auto;
    }

    .pillar__excluded strong {
      color: var(--tpi-text);
      font-size: 0.9rem;
    }

    .pillar__excluded p {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.78rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WellbeingPillarCardComponent {
  readonly component = input.required<WellbeingComponent>();
  readonly weak = input(false);

  private readonly i18n = inject(I18nPort);

  readonly locale = computed(() => localeOf(this.i18n.lang()));
  readonly nameKey = computed(() => componentNameKey(this.component().key));
  readonly nameLabel = computed(() => {
    this.i18n.lang();
    const key = this.nameKey();
    return key ? this.i18n.t(key) : this.component().key;
  });
  readonly icon = computed(() => componentIcon(this.component().key));
  readonly tone = computed(() => componentTone(this.component().key));
  readonly progressTone = computed(() => {
    const tone = this.tone();
    return tone === 'secondary' ? ('secondary' as const) : tone;
  });
  readonly weight = computed(() => weightPercent(this.component().weight));
  readonly note = computed(() => this.component().note ?? 0);
  readonly noteLabel = computed(() => formatScore(this.component().note, this.locale()));
  readonly qualityLabel = computed(() => {
    this.i18n.lang();
    const key = qualityKey(this.component().detail.quality);
    return key ? this.i18n.t(key) : null;
  });
  readonly detailLines = computed(() =>
    componentDetailLines(this.component(), this.locale(), this.qualityLabel()),
  );
  readonly contribution = computed(() => contributionLabel(this.component(), this.locale()));
}
