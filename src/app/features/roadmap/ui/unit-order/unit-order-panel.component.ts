import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { UnitOverview, UnitState } from '../../domain/unit-overview';

/**
 * Explicit order of the course units for the student (archipelago and unit page): the position the
 * course list edits, the state of each unit and, for a locked one, why it is closed and what to do
 * next. A locked unit is covered by a fog veil (a token-based layer, not plain opacity) and says so
 * in words, so the reason is read by a screen reader and never depends on colour alone.
 */
@Component({
  selector: 'app-unit-order-panel',
  imports: [GenericBadge, GenericButton, GenericDisclosure, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-disclosure
      [title]="'worldsPage.unitOrder.title' | t"
      [summary]="'worldsPage.unitOrder.summary' | t: { count: units().length }"
      [count]="units().length"
      [(open)]="open"
    >
      <p class="unit-order-intro">{{ 'worldsPage.unitOrder.intro' | t }}</p>
      <ol class="unit-order-list" role="list">
        @for (unit of units(); track unit.id) {
          <li class="unit-row" [class.unit-row-locked]="unit.state === 'locked'">
            @if (unit.state === 'locked') {
              <span class="unit-fog" aria-hidden="true"></span>
            }
            <div class="unit-row-body">
              <div class="unit-row-head">
                <span class="unit-position">
                  {{ 'worldsPage.unitOrder.position' | t: { position: unit.position } }}
                </span>
                <span class="unit-name">{{ unit.name }}</span>
                <generic-badge [tone]="toneOf(unit.state)" size="sm">
                  {{ stateKeyOf(unit.state) | t }}
                </generic-badge>
              </div>
              @if (unit.reason; as reason) {
                <p class="unit-row-detail">
                  <span class="unit-detail-label">
                    {{ 'worldsPage.unitOrder.reasonLabel' | t }}
                  </span>
                  {{ reason.key | t: reason.params }}
                </p>
              }
              @if (unit.nextStep; as nextStep) {
                <p class="unit-row-detail">
                  <span class="unit-detail-label">
                    {{ 'worldsPage.unitOrder.nextStepLabel' | t }}
                  </span>
                  {{ nextStep.key | t: nextStep.params }}
                </p>
              }
              @if (unit.state === 'locked') {
                <p class="unit-row-fog-note">{{ 'worldsPage.unitOrder.fogNote' | t }}</p>
              }
            </div>
            <generic-button
              class="unit-row-action"
              variant="secondary"
              size="sm"
              [attr.aria-label]="'worldsPage.unitOrder.viewOnMapOf' | t: { name: unit.name }"
              (click)="picked.emit(unit.id)"
            >
              {{ 'worldsPage.unitOrder.viewOnMap' | t }}
            </generic-button>
          </li>
        }
      </ol>
    </generic-disclosure>
  `,
  styles: `
    :host {
      display: block;
    }
    .unit-order-intro {
      margin-bottom: var(--space-3);
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }
    .unit-order-list {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .unit-row {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--tpi-text) 15%, transparent);
      border-radius: var(--radius-control);
      background: color-mix(in srgb, var(--tpi-surface) 80%, transparent);
    }
    .unit-row-locked {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--tpi-text) 30%, transparent);
    }
    /* The fog: a token-built veil over the locked unit, never plain opacity. */
    .unit-fog {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background:
        repeating-linear-gradient(
          115deg,
          color-mix(in srgb, var(--tpi-text) 8%, transparent) 0 10px,
          transparent 10px 22px
        ),
        color-mix(in srgb, var(--tpi-surface) 55%, transparent);
      backdrop-filter: blur(2px);
      pointer-events: none;
    }
    .unit-row-body {
      position: relative;
      flex: 1;
      min-width: 12rem;
    }
    .unit-row-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .unit-position {
      font-family: var(--font-ui);
      font-size: var(--fs-micro);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--tpi-text-secondary);
    }
    .unit-name {
      font-family: var(--font-display);
      font-size: var(--fs-body);
      font-weight: 700;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }
    .unit-row-detail {
      margin-top: var(--space-1);
      font-size: var(--fs-small);
      line-height: 1.45;
      color: var(--tpi-text-secondary);
    }
    .unit-detail-label {
      font-weight: 700;
      color: var(--tpi-text);
    }
    .unit-row-fog-note {
      margin-top: var(--space-1);
      font-size: var(--fs-micro);
      font-weight: 700;
      color: var(--tpi-text);
    }
    .unit-row-action {
      position: relative;
      flex-shrink: 0;
    }
    @media (max-width: 30rem) {
      .unit-row-body {
        min-width: 0;
      }
      .unit-row-action {
        width: 100%;
      }
    }
  `,
})
export class UnitOrderPanelComponent {
  readonly units = input.required<readonly UnitOverview[]>();
  /** The student picked a unit to look at on the map. */
  readonly picked = output<string>();
  protected readonly open = signal(true);

  protected toneOf(state: UnitState): 'success' | 'danger' | 'neutral' {
    if (state === 'complete') return 'success';
    return state === 'locked' ? 'danger' : 'neutral';
  }

  protected stateKeyOf(state: UnitState): string {
    return `worldsPage.unitOrder.state.${state}`;
  }
}
