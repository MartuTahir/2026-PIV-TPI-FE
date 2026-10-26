import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCallout, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { evidenceFlagFacts } from '../../data-access/evidence-flag-facts';
import {
  EvidenceReviewSignalSummary,
  evidenceReviewSignalTone,
  evidenceSignalSections,
} from '../../data-access/evidence-review-signals';
import { EvidenceFlag, TimelineItem } from '../../evidence-panel.models';
import { EvidenceLinkedEventsComponent } from '../evidence-linked-events/evidence-linked-events.component';

const I18N = 'evidencePanel.charts.reviewSignals';

/**
 * Automatic signals are contextual evidence, never professor-authored decisions. Behavior that
 * may call for a review comes first and alone sets the priority; how far the evidence can be
 * trusted and the technical context of the capture follow, collapsed, so a connection hiccup is
 * never read as suspicion of the student.
 */
@Component({
  selector: 'app-evidence-review-signals',
  imports: [
    GenericCallout,
    GenericDisclosure,
    EvidenceLinkedEventsComponent,
    NgTemplateOutlet,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #groups let-summary let-open="open">
      @for (group of summary.groups; track group.code) {
        <generic-disclosure
          [title]="i18n + '.types.' + group.labelKey | t"
          [summary]="i18n + '.counts' | t: { count: group.count, events: group.eventCount }"
          [open]="open"
        >
          <dl class="explain">
            @for (part of explainParts; track part) {
              <div>
                <dt>{{ i18n + '.explainLabels.' + part | t }}</dt>
                <dd>{{ i18n + '.explain.' + group.labelKey + '.' + part | t }}</dd>
              </div>
            }
          </dl>
          @for (flag of group.flags; track $index) {
            <div class="instance">
              @if (facts(flag); as params) {
                <p class="facts">{{ i18n + '.facts.' + group.labelKey | t: params }}</p>
              }
              @if (flag.evidenceEventIds.length) {
                <app-evidence-linked-events
                  [eventIds]="flag.evidenceEventIds"
                  [metadata]="metadata()"
                  (eventSelected)="eventSelected.emit($event)"
                />
              }
            </div>
          }
        </generic-disclosure>
      }
    </ng-template>

    <section aria-labelledby="automatic-signals-title">
      <generic-callout [tone]="tone()" [title]="i18n + '.priority.' + tone() | t">
        <p id="automatic-signals-title">
          {{
            (sections().review.count ? i18n + '.found' : i18n + '.empty')
              | t: { count: sections().review.count, events: sections().review.eventCount }
          }}
        </p>
        <p>{{ i18n + '.notice' | t }}</p>
      </generic-callout>
      <ng-container
        [ngTemplateOutlet]="groups"
        [ngTemplateOutletContext]="{ $implicit: sections().review, open: true }"
      />
      @if (sections().integrity.count) {
        <generic-disclosure
          [title]="i18n + '.sections.integrity.title' | t"
          [summary]="i18n + '.sections.integrity.count' | t: { count: sections().integrity.count }"
        >
          <p class="section-note">{{ i18n + '.sections.integrity.description' | t }}</p>
          <ng-container
            [ngTemplateOutlet]="groups"
            [ngTemplateOutletContext]="{ $implicit: sections().integrity, open: false }"
          />
        </generic-disclosure>
      }
      @if (sections().technical.count) {
        <generic-disclosure
          [title]="i18n + '.sections.technical.title' | t"
          [summary]="i18n + '.sections.technical.count' | t: { count: sections().technical.count }"
        >
          <p class="section-note">{{ i18n + '.sections.technical.description' | t }}</p>
          <ng-container
            [ngTemplateOutlet]="groups"
            [ngTemplateOutletContext]="{ $implicit: sections().technical, open: false }"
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
    .explain {
      display: grid;
      gap: var(--space-2);
      margin: 0 0 var(--space-3);
    }
    .explain dt {
      font-weight: 600;
      color: var(--tpi-text-primary);
    }
    .explain dd {
      margin: 0;
      max-width: 70ch;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
    }
    .instance {
      display: grid;
      gap: var(--space-2);
      padding-top: var(--space-2);
      border-top: 1px solid var(--tpi-border);
    }
    .facts {
      margin: 0;
      color: var(--tpi-text-primary);
      font-weight: 500;
    }
  `,
})
export class EvidenceReviewSignalsComponent {
  readonly flags = input<readonly EvidenceFlag[]>([]);
  readonly metadata = input<readonly TimelineItem[]>([]);
  readonly eventSelected = output<string>();
  protected readonly i18n = I18N;
  protected readonly explainParts = ['what', 'why', 'limit'] as const;
  readonly sections = computed(() => evidenceSignalSections(this.flags()));
  /** Only behavior worth a look sets the priority; integrity and technical notes never do. */
  readonly signals = computed<EvidenceReviewSignalSummary>(() => this.sections().review);
  readonly tone = computed(() => evidenceReviewSignalTone(this.signals().count));

  protected facts(flag: EvidenceFlag) {
    return evidenceFlagFacts(flag);
  }
}
