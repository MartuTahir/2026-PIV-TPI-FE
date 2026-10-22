import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCallout, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import {
  evidenceReviewSignals,
  evidenceReviewSignalTone,
} from '../../data-access/evidence-review-signals';
import { EvidenceFlag, TimelineItem } from '../../evidence-panel.models';
import { EvidenceLinkedEventsComponent } from '../evidence-linked-events/evidence-linked-events.component';

/** Automatic signals are contextual evidence, never professor-authored decisions. */
@Component({
  selector: 'app-evidence-review-signals',
  imports: [GenericCallout, GenericDisclosure, EvidenceLinkedEventsComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="automatic-signals-title">
      <generic-callout
        [tone]="tone()"
        [title]="'evidencePanel.charts.reviewSignals.priority.' + tone() | t"
      >
        <p id="automatic-signals-title">
          {{
            (signals().count
              ? 'evidencePanel.charts.reviewSignals.found'
              : 'evidencePanel.charts.reviewSignals.empty'
            ) | t: { count: signals().count, events: signals().eventCount }
          }}
        </p>
        <p>{{ 'evidencePanel.charts.reviewSignals.notice' | t }}</p>
      </generic-callout>
      @for (group of linkedGroups(); track group.code) {
        <generic-disclosure
          [title]="'evidencePanel.charts.reviewSignals.types.' + group.labelKey | t"
          [summary]="
            'evidencePanel.charts.reviewSignals.counts'
              | t: { count: group.count, events: group.eventCount }
          "
          [open]="true"
        >
          @if (group.code === 'CHAIN_BREAK') {
            <p>{{ 'evidencePanel.charts.reviewSignals.chainReason' | t }}</p>
          }
          <app-evidence-linked-events
            [eventIds]="group.eventIds"
            [metadata]="metadata()"
            (eventSelected)="eventSelected.emit($event)"
          />
        </generic-disclosure>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    section {
      display: grid;
      gap: var(--space-3);
    }
    p {
      max-width: 70ch;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
    }
  `,
})
export class EvidenceReviewSignalsComponent {
  readonly flags = input<readonly EvidenceFlag[]>([]);
  readonly metadata = input<readonly TimelineItem[]>([]);
  readonly eventSelected = output<string>();
  readonly signals = computed(() => evidenceReviewSignals(this.flags()));
  /** Interval-only signals remain in the chronology, without empty event disclosures here. */
  readonly linkedGroups = computed(() =>
    this.signals().groups.filter(group => group.eventCount > 0),
  );
  readonly tone = computed(() => evidenceReviewSignalTone(this.signals().count));
}
