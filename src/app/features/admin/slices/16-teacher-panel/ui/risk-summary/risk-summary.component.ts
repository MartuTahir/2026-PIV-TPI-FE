import { ChangeDetectionStrategy, Component, computed, input, inject } from '@angular/core';

import { ArcadeTone, GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RiskLevel } from '../../../../data-access/reports.models';
import {
  RISK_LEVELS_BY_SEVERITY,
  approvalRateLabel,
  countAtLevel,
} from '../../data-access/teacher-panel.models';
import { riskWords } from '../../data-access/teacher-panel.view';

const LEVEL_TONES: Readonly<Record<RiskLevel, ArcadeTone>> = {
  RED: 'danger',
  YELLOW: 'gold',
  GREEN: 'success',
};

/** Stat of one risk level: its words and how many students are in it. */
interface LevelCard {
  level: RiskLevel;
  words: string;
  count: number;
  tone: ArcadeTone;
}

/**
 * Course aggregates of the teacher panel (HU12): how many students there are, how many sit at
 * each risk level, the approval rate of the course and how many got worse or better. Each level is named in words, so the
 * color is never the only way to tell them apart.
 */
@Component({
  selector: 'app-teacher-panel-risk-summary',
  imports: [GenericStat, TPipe],
  templateUrl: './risk-summary.component.html',
  styleUrl: './risk-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelRiskSummaryComponent {
  private readonly i18n = inject(I18nPort);

  /** Students per risk level, as the backend aggregates them. */
  readonly distribution = input.required<Partial<Record<RiskLevel, number>>>();

  /** Students of the course. */
  readonly total = input.required<number>();

  /** Approval rate of the course in percent, or null when it cannot be computed. */
  readonly approvalRate = input.required<number | null>();

  /** Students whose risk got worse since the previous computation. */
  readonly worsened = input(0);

  /** Students whose risk got better since the previous computation. */
  readonly improved = input(0);

  readonly levels = computed<LevelCard[]>(() => {
    this.i18n.lang();
    return RISK_LEVELS_BY_SEVERITY.map(level => ({
      level,
      words: riskWords(level, this.i18n),
      count: countAtLevel({ riskDistribution: this.distribution() }, level),
      tone: LEVEL_TONES[level],
    }));
  });

  readonly approvalText = computed(() => {
    this.i18n.lang();
    return approvalRateLabel(this.approvalRate(), this.i18n);
  });
}
