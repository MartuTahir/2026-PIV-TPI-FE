import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericPopover, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { EVIDENCE_HELP_TOPICS } from '../../help-topics';
import { EvidenceFlag, EvidenceSummary } from '../../evidence-panel.models';
import { evidenceValueText } from '../../evidence-catalog';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { EvidenceTelemetryRange } from '../../data-access/evidence-telemetry.models';
import { EvidenceFlagsPanelComponent } from '../evidence-flags-panel/evidence-flags-panel.component';
import { EvidenceGapBlockComponent } from '../evidence-gap-block/evidence-gap-block.component';

/** Compact identity and integrity context; charts own the aggregate visualizations. */
@Component({
  selector: 'app-evidence-summary-header',
  imports: [
    GenericBadge,
    GenericPopover,
    GenericTitle,
    HelpHintComponent,
    TPipe,
    EvidenceFlagsPanelComponent,
    EvidenceGapBlockComponent,
  ],
  template: `
    <section class="summary" [attr.aria-label]="'evidencePanel.summary.ariaLabel' | t">
      <header class="summary__header">
        <div>
          <div class="summary__title-row">
            <generic-title [level]="1">{{ 'evidencePanel.summary.title' | t }}</generic-title>
            <app-help-hint [topic]="help.capture" />
          </div>
          <p class="summary__student">
            {{ studentName() || ('evidencePanel.summary.studentUnavailable' | t) }}
          </p>
        </div>
        <div class="summary__integrity">
          <generic-badge [tone]="verdictTone(summary().chainVerdict)" size="sm">
            {{ valueText('chain', summary().chainVerdict) }}
          </generic-badge>
          <generic-popover
            [triggerLabel]="'evidencePanel.summary.anchors.title' | t"
            placement="bottom"
            alignment="end"
          >
            <span popoverTrigger>{{ 'evidencePanel.summary.integrityHelp' | t }}</span>
            <p>{{ 'evidencePanel.summary.integrityLimit' | t }}</p>
            @if (summary().anchors.length === 0) {
              <p>{{ 'evidencePanel.summary.anchors.empty' | t }}</p>
            }
            @for (anchor of summary().anchors; track anchor.day) {
              <p>
                <generic-badge [tone]="anchorTone(anchor.status)" size="sm">
                  {{ anchor.day }} · {{ valueText('anchor', anchor.status) }}
                </generic-badge>
              </p>
            }
          </generic-popover>
          @if (summary().flags.length || summary().gaps.length) {
            <generic-popover
              [triggerLabel]="'evidencePanel.summary.reviewDetails' | t"
              placement="bottom"
              alignment="end"
              [width]="420"
            >
              <span popoverTrigger>
                {{
                  'evidencePanel.summary.reviewCount'
                    | t: { count: summary().flags.length + summary().gaps.length }
                }}
              </span>
              <app-evidence-flags-panel
                [flags]="summary().flags"
                (flagClicked)="flagClicked.emit($event)"
              />
              @for (gap of summary().gaps; track gap.kind + gap.from + gap.to) {
                <app-evidence-gap-block [gap]="gap" />
              }
            </generic-popover>
          }
        </div>
      </header>
      <ul class="summary__sessions" [attr.aria-label]="'evidencePanel.summary.sessions.title' | t">
        @for (session of visibleSessions(); track session.sessionId) {
          <li class="summary__session">
            <strong>
              {{
                sessionDevices()[session.sessionId] ||
                  ('evidencePanel.summary.deviceUnavailable' | t)
              }}
            </strong>
            <span class="summary__session-number">
              {{
                'evidencePanel.summary.sessionNumber'
                  | t: { number: sessionNumber(session.sessionId) }
              }}
            </span>
            <generic-badge [tone]="sessionStateTone(session.state)" size="sm">
              {{ valueText('session', session.state) }}
            </generic-badge>
            <span class="summary__session-time">
              <time [attr.datetime]="session.startedAt">{{ timestamp(session.startedAt) }}</time>
              @if (session.endedAt; as endedAt) {
                <span aria-hidden="true">→</span>
                <time [attr.datetime]="endedAt">{{ timestamp(endedAt) }}</time>
              }
            </span>
            @if (session.chainVerdict !== summary().chainVerdict) {
              <generic-badge [tone]="verdictTone(session.chainVerdict)" size="sm">
                {{ valueText('chain', session.chainVerdict) }}
              </generic-badge>
            }
          </li>
        } @empty {
          <li>{{ 'evidencePanel.summary.sessions.empty' | t }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    .summary {
      display: grid;
      gap: 0.75rem;
    }
    .summary__header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .summary__student {
      margin: 0.125rem 0 0;
      font-size: var(--fs-body);
      color: var(--tpi-text);
    }
    .summary__title-row {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
      flex-shrink: 0;
    }
    .summary__title-row generic-title {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .summary__title-row app-help-hint {
      flex-shrink: 0;
    }
    .summary__integrity {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .summary__sessions {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.5rem;
      max-height: 9rem;
      overflow: auto;
    }
    .summary__session {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem 0.75rem;
      padding-block: 0.5rem;
      border-block: 1px solid var(--tpi-border);
      font-size: var(--fs-small);
    }
    .summary__session strong {
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }
    .summary__session-number,
    .summary__session-time {
      color: var(--tpi-text);
    }
    .summary__session-time {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
      margin-inline-start: auto;
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 40rem) {
      .summary__session-time {
        flex-basis: 100%;
        margin-inline-start: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceSummaryHeaderComponent {
  protected readonly help = EVIDENCE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  readonly summary = input.required<EvidenceSummary>();
  readonly timeRange = input<EvidenceTelemetryRange | null>(null);
  readonly visibleSessions = computed(() => {
    const range = this.timeRange();
    return this.summary().sessions.filter(
      session =>
        !range ||
        (Date.parse(session.startedAt) < Date.parse(range.toTs) &&
          (!session.endedAt || Date.parse(session.endedAt) >= Date.parse(range.fromTs))),
    );
  });
  /** Supplied only by an authorized identity read; never inferred from the viewer. */
  readonly studentName = input<string | null>(null);
  /** Human-readable device metadata, when an authorized session read provides it. */
  readonly sessionDevices = input<Readonly<Record<string, string>>>({});
  readonly flagClicked = output<EvidenceFlag>();

  sessionNumber(id: string): number {
    return this.summary().sessions.findIndex(session => session.sessionId === id) + 1;
  }

  valueText(family: string, code: string): string {
    return evidenceValueText(this.i18n, family, code);
  }
  timestamp(value: string | null | undefined): string {
    return formatEvidenceTimestamp(value, this.i18n.locale());
  }
  anchorTone(status: string): 'success' | 'danger' | 'neutral' {
    return status === 'VERIFIED' ? 'success' : status === 'MISMATCH' ? 'danger' : 'neutral';
  }
  verdictTone(verdict: string): 'success' | 'danger' | 'neutral' {
    return verdict === 'OK' ? 'success' : verdict === 'BREAK' ? 'danger' : 'neutral';
  }
  sessionStateTone(state: string): 'success' | 'primary' | 'gold' | 'danger' | 'neutral' {
    switch (state) {
      case 'ACTIVE':
        return 'success';
      case 'ENDED':
        return 'primary';
      case 'EXPIRED':
        return 'gold';
      case 'REVOKED':
        return 'danger';
      default:
        return 'neutral';
    }
  }
}
