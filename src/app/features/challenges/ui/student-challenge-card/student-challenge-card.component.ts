import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, Tone } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { StudentChallengeItem } from '../../types/student-challenges.models';

/**
 * Presentational card for an individual student challenge row.
 * Renders in compact, scan-friendly list format.
 */
@Component({
  selector: 'app-student-challenge-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, TPipe],
  template: `
    <generic-card padding="md">
      <article class="row-layout">
        <div class="row-main">
          <h3 class="row-title">{{ challenge().title }}</h3>

          <div class="row-badges">
            <span class="cohort-tag">{{ challenge().cohortName }}</span>
            <generic-badge [tone]="typeTone()" size="sm">
              {{ 'studentChallenges.types.' + challenge().type | t }}
            </generic-badge>
            <generic-badge [tone]="difficultyTone()" size="sm">
              {{ 'studentChallenges.difficulties.' + challenge().difficulty | t }}
            </generic-badge>
            @if (challenge().mandatory) {
              <generic-badge tone="danger" size="sm">
                {{ 'studentChallenges.mandatory' | t }}
              </generic-badge>
            }
          </div>

          @if (challenge().description) {
            <p class="row-desc">{{ challenge().description }}</p>
          }
        </div>

        <div class="row-meta">
          <div class="meta-status">
            <generic-badge [tone]="statusTone()" size="sm">
              {{ 'studentChallenges.statuses.' + challenge().status | t }}
              @if (challenge().score !== null) {
                ({{ challenge().score }} pts)
              }
            </generic-badge>
          </div>

          <div class="meta-date">
            <svg
              class="meta-icon"
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span class="meta-label">{{ 'studentChallenges.dueDateLabel' | t }}:</span>
            <span class="meta-date-val">{{ formattedDueDate() }}</span>
          </div>

          <div class="meta-rewards">
            <span class="reward-pill reward-coins">
              <svg
                class="reward-icon"
                aria-hidden="true"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none" />
                <circle cx="12" cy="12" r="4" fill="currentColor" />
              </svg>
              <span>+{{ challenge().coinsReward }}</span>
            </span>
            <span class="reward-pill reward-xp">
              <svg
                class="reward-icon"
                aria-hidden="true"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span>+{{ challenge().xpReward }} XP</span>
            </span>
            @if (challenge().retries > 0) {
              <span class="retries-pill">
                {{ challenge().retriesUsed }}/{{ challenge().retries }}
                {{ 'studentChallenges.retriesUsed' | t }}
              </span>
            }
          </div>
        </div>

        <div class="row-actions">
          <generic-button
            [variant]="buttonVariant()"
            size="sm"
            type="button"
            [ariaLabel]="actionLabel() + ': ' + challenge().title"
            (click)="action.emit(challenge())"
          >
            {{ actionLabel() }}
          </generic-button>
        </div>
      </article>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .row-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 1.5rem;
      align-items: center;
    }

    .row-main {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .row-title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 600;
      line-height: 1.35;
      color: var(--tpi-text, #f0f0f0);
    }

    .row-badges {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }

    .cohort-tag {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-primary, #00d4ff);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .row-desc {
      margin: 0.15rem 0 0;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary, #a0a0a0);
      line-height: 1.4;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 65ch;
    }

    .row-meta {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      align-items: flex-end;
      font-size: 0.825rem;
      min-width: 11rem;
    }

    .meta-date {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      color: var(--tpi-text-secondary, #a0a0a0);
    }

    .meta-icon {
      flex-shrink: 0;
      opacity: 0.75;
    }

    .meta-label {
      color: var(--tpi-text-secondary, #a0a0a0);
    }

    .meta-date-val {
      color: var(--tpi-text, #f0f0f0);
      font-weight: 500;
    }

    .meta-rewards {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .reward-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      font-size: 0.75rem;
      padding: 0.15rem 0.5rem;
      border-radius: 4px;
      font-weight: 600;
    }

    .reward-coins {
      background: rgba(255, 215, 0, 0.12);
      color: var(--tpi-warning, #ffd700);
    }

    .reward-xp {
      background: rgba(0, 212, 255, 0.12);
      color: var(--tpi-primary, #00d4ff);
    }

    .reward-icon {
      flex-shrink: 0;
    }

    .retries-pill {
      font-size: 0.75rem;
      padding: 0.15rem 0.5rem;
      border-radius: 4px;
      background: var(--tpi-surface, rgba(255, 255, 255, 0.06));
      color: var(--tpi-text-secondary, #a0a0a0);
      border: 1px solid var(--tpi-border, rgba(255, 255, 255, 0.08));
    }

    .row-actions {
      display: flex;
      align-items: center;
      flex-shrink: 0;
    }

    @media (max-width: 820px) {
      .row-layout {
        grid-template-columns: 1fr;
        gap: 0.85rem;
        align-items: stretch;
      }

      .row-desc {
        white-space: normal;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }

      .row-meta {
        align-items: flex-start;
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: space-between;
        padding-top: 0.5rem;
        border-top: 1px solid var(--tpi-border, rgba(255, 255, 255, 0.08));
      }

      .row-actions {
        justify-content: flex-end;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentChallengeCardComponent {
  readonly challenge = input.required<StudentChallengeItem>();
  readonly action = output<StudentChallengeItem>();

  readonly typeTone = computed<Tone>(() =>
    this.challenge().type === 'PRACTICAL' ? 'primary' : 'secondary',
  );

  readonly difficultyTone = computed<Tone>(() => {
    switch (this.challenge().difficulty) {
      case 'BASIC':
        return 'neutral';
      case 'MEDIUM':
        return 'gold';
      case 'ADVANCED':
        return 'danger';
    }
  });

  readonly statusTone = computed<Tone>(() => {
    switch (this.challenge().status) {
      case 'PASSED':
        return 'success';
      case 'IN_PROGRESS':
        return 'primary';
      case 'SUBMITTED':
        return 'gold';
      case 'EXPIRED':
      case 'FAILED':
        return 'danger';
      case 'PENDING':
      default:
        return 'neutral';
    }
  });

  readonly buttonVariant = computed(() => {
    const s = this.challenge().status;
    if (s === 'IN_PROGRESS' || s === 'PENDING') {
      return 'primary';
    }
    return 'ghost';
  });

  readonly actionLabel = computed(() => {
    switch (this.challenge().status) {
      case 'PENDING':
        return 'Comenzar';
      case 'IN_PROGRESS':
        return 'Continuar';
      case 'PASSED':
      case 'SUBMITTED':
      case 'FAILED':
      case 'EXPIRED':
      default:
        return 'Ver entrega';
    }
  });

  readonly formattedDueDate = computed(() => {
    const due = this.challenge().dueDate;
    if (!due) return 'Sin límite';
    const date = new Date(due);
    return Number.isNaN(date.getTime()) ? due : date.toLocaleDateString('es-AR');
  });
}
