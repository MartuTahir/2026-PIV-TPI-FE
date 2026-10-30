import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  categoryLabel,
  datasetLabel,
  severityLabel,
  severityTone,
} from '../../data-access/moderation-labels';
import { CorpusCase } from '../../data-access/moderation.models';

/** One corpus case in the cards view: reference, set, the message and what must happen to it. */
@Component({
  selector: 'app-corpus-case-card',
  imports: [GenericBadge, GenericButton, GenericCard, TPipe],
  templateUrl: './corpus-case-card.component.html',
  styleUrl: './corpus-case-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorpusCaseCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly corpusCase = input.required<CorpusCase>();
  readonly opened = output<void>();

  readonly category = computed(() => categoryLabel(this.i18n, this.corpusCase().category));
  readonly dataset = computed(() => datasetLabel(this.i18n, this.corpusCase().dataset));
  readonly severity = computed(() => severityLabel(this.i18n, this.corpusCase().expectedSeverity));
  readonly tone = computed(() => severityTone(this.corpusCase().expectedSeverity));
}
