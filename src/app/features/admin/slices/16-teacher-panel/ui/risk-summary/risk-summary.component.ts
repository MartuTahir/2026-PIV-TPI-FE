import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ArcadeTone, GenericCard } from '@2026-p4-fe/ui';

import { RiskLevel } from '../../../../data-access/reports.models';
import {
  RISK_LEVELS_BY_SEVERITY,
  approvalRateLabel,
  countAtLevel,
} from '../../data-access/teacher-panel.models';
import { RISK_SEMAPHORE, riskWords } from '../../data-access/teacher-panel.view';

const LEVEL_TONES: Readonly<Record<RiskLevel, ArcadeTone>> = {
  RED: 'red',
  YELLOW: 'gold',
  GREEN: 'green',
};

/** Card of one risk level: its words (with the semaphore) and how many students are in it. */
interface LevelCard {
  level: RiskLevel;
  /** Semaphore of the level; decoration, the words say it. */
  semaphore: string;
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
  imports: [GenericCard],
  templateUrl: './risk-summary.component.html',
  styleUrl: './risk-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelRiskSummaryComponent {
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

  readonly levels = computed<LevelCard[]>(() =>
    RISK_LEVELS_BY_SEVERITY.map(level => ({
      level,
      semaphore: RISK_SEMAPHORE[level],
      words: riskWords(level),
      count: countAtLevel({ riskDistribution: this.distribution() }, level),
      tone: LEVEL_TONES[level],
    })),
  );

  readonly approvalText = computed(() => approvalRateLabel(this.approvalRate()));
}
