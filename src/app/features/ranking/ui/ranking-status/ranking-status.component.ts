import { Component, computed, input, output } from '@angular/core';

import { RankingRow, StudentRankingView } from '../../data-access/ranking.models';
import { inRiskRegularity, isCandidatePromotion } from '../../domain/ranking.rules';

type ZoneStatus = 'promotion' | 'risk' | 'outside' | 'inactive';
type Tone = 'ok' | 'risk' | 'info';

const COPY: Record<ZoneStatus, { tag: string; sub: string; tone: Tone }> = {
  promotion: {
    tag: 'ESTÁS EN ZONA DE PROMOCIÓN',
    sub: 'P90 · 0 vidas perdidas en el curso · 100 % de obligatorios (RF-RNK-05)',
    tone: 'ok',
  },
  risk: {
    tag: 'ESTÁS EN ZONA DE RIESGO',
    sub: 'P10 · obligatorios sin cerrar — tu regularidad está en juego (RF-RNK-06)',
    tone: 'risk',
  },
  outside: {
    tag: 'SIN PUESTO',
    sub: 'No figurás en esta cohorte todavía',
    tone: 'info',
  },
  inactive: {
    tag: 'PERCENTILES INACTIVOS',
    sub: 'La cohorte aún no llega a 10 inscriptos (RF-RNK-09)',
    tone: 'info',
  },
};

/** Banner with the academic status of the student's own row (ALUMNO view of the ranking). */
@Component({
  selector: 'app-ranking-status',
  template: `
    @if (view().me; as me) {
      @if (copy(); as c) {
        <button type="button" class="rk-status rk-status--{{ c.tone }}" (click)="picked.emit(me)">
          <span class="rk-status__pos">
            <span class="rk-status__pos-num tabular">{{ pad(me.position) }}</span>
            <span class="rk-status__pos-tot">/ {{ view().totalEnrolled }}</span>
          </span>
          <span class="rk-status__body">
            <span class="rk-status__tag">{{ c.tag }}</span>
            <span class="rk-status__sub">{{ c.sub }}</span>
          </span>
          <span class="rk-status__pctil">P{{ me.percentile }}</span>
        </button>
      }
    } @else if (copy(); as c) {
      <div class="rk-status rk-status--info">
        <span class="rk-status__body">
          <span class="rk-status__tag">{{ c.tag }}</span>
          <span class="rk-status__sub">{{ c.sub }}</span>
        </span>
      </div>
    }
  `,
  styles: `
    .rk-status {
      display: flex;
      align-items: center;
      gap: 1rem;
      width: 100%;
      text-align: left;
      padding: 0.9rem 1.1rem;
      margin-bottom: 0.4rem;
      border: 2px solid var(--rk-status-color, var(--rk-cyan));
      border-left-width: 8px;
      border-radius: 3px;
      background: var(--rk-status-fill, rgba(0, 229, 255, 0.08));
      box-shadow:
        inset 0 0 24px var(--rk-status-fill, rgba(0, 229, 255, 0.08)),
        0 0 18px var(--rk-status-glow, rgba(0, 229, 255, 0.28));
      cursor: pointer;
      transition:
        transform 0.15s ease,
        box-shadow 0.15s ease;
    }
    button.rk-status:hover {
      transform: translateX(2px);
      box-shadow:
        inset 0 0 24px var(--rk-status-fill, rgba(0, 229, 255, 0.08)),
        0 0 26px var(--rk-status-glow, rgba(0, 229, 255, 0.42));
    }
    .rk-status--info {
      --rk-status-color: var(--rk-cyan);
      --rk-status-fill: rgba(0, 229, 255, 0.08);
      --rk-status-glow: rgba(0, 229, 255, 0.28);
    }
    .rk-status__pos {
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      line-height: 1;
      color: var(--rk-status-color);
    }
    .rk-status__pos-num {
      font-family: var(--font-console);
      font-size: 2.4rem;
    }
    .rk-status__pos-tot {
      font-family: var(--font-console);
      font-size: 0.9rem;
      opacity: 0.7;
    }
    .rk-status__body {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      min-width: 0;
    }
    .rk-status__tag {
      font-family: var(--font-title);
      font-size: 0.72rem;
      letter-spacing: 0.08em;
      line-height: 1.4;
      color: var(--rk-status-color);
      text-shadow: 0 0 8px var(--rk-status-glow);
    }
    .rk-status__sub {
      font-family: var(--font-console);
      font-size: 1rem;
      color: var(--rk-ink);
      opacity: 0.85;
    }
    .rk-status__pctil {
      flex-shrink: 0;
      margin-left: auto;
      font-family: var(--font-console);
      font-size: 1.5rem;
      color: var(--rk-status-color);
      text-shadow: 0 0 8px var(--rk-status-glow);
    }

    .rk-tag {
      display: inline-block;
      margin-top: 0.15rem;
      font-family: var(--font-title);
      font-size: 0.42rem;
      letter-spacing: 0.06em;
      padding: 0.28rem 0.4rem;
      border: 2px solid currentColor;
      border-radius: 2px;
      line-height: 1;
    }
  `,
})
export class RankingStatusComponent {
  readonly view = input.required<StudentRankingView>();
  readonly picked = output<RankingRow>();

  /** Status of the own row — `null` = regular student, no banner. */
  private readonly status = computed<ZoneStatus | null>(() => {
    const v = this.view();
    const me = v.me;
    if (!me) return 'outside';
    if (!v.cutoffs) return 'inactive';
    if (isCandidatePromotion(me)) return 'promotion';
    if (inRiskRegularity(me)) return 'risk';
    return null;
  });
  protected readonly copy = computed(() => {
    const e = this.status();
    return e ? COPY[e] : null;
  });

  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }
}
