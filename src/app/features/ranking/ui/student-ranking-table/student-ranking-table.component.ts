import { Component, computed, input, output } from '@angular/core';
import { RankingRow, RankingAnonRow, StudentRankingView } from '../../data-access/ranking.models';
import { inRiskRegularity, isCandidatePromotion } from '../../domain/ranking.rules';
import { AvatarSpriteComponent } from '../../../roadmap/ui/avatar-sprite/avatar-sprite.component';
import { RankingStatusComponent } from '../ranking-status/ranking-status.component';

type ListRow = RankingRow | RankingAnonRow;

function isIdentified(f: ListRow): f is RankingRow {
  return 'name' in f;
}

/**
 * ALUMNO view (RF-RNK-03). Unified screen: there is NO podium. A single scrollable
 * list, all anonymized except the own row, where the academic status is the
 * protagonist:
 *  - PROMOCIÓN (green) → row in P90 that also has 0 historical lost lives and
 *    100 % of the mandatory items passed (RF-RNK-05). If it is in P90 without meeting both,
 *    it is shown as a regular student.
 *  - RIESGO (red) → row in P10 that did not pass all the mandatory items (RF-RNK-06).
 * It does not decide privacy: it renders what the adapter already trimmed.
 */
@Component({
  selector: 'app-student-ranking-table',
  imports: [AvatarSpriteComponent, RankingStatusComponent],
  template: `
    <app-ranking-status [view]="view()" (picked)="picked.emit($event)" />

    <!-- ══ Header + full cohort (anonymous except your row) ══ -->
    <div class="rk-head">
      <span style="text-align:center">POS</span>
      <span>Estudiante</span>
      <span style="text-align:center">Pctil</span>
      <span style="text-align:center">Nivel</span>
      <span style="text-align:right">XP</span>
    </div>

    @if (!view().cutoffs) {
      <div class="rk-divider">
        <span class="rk-divider__bar"></span>
        <span class="rk-divider__label">PERCENTILES INACTIVOS (RF-RNK-09)</span>
        <span class="rk-divider__bar"></span>
      </div>
    }

    @for (f of rows(); track f.position) {
      <!-- Closes the promotion zone: goes between the last P90 row and the first regular one. -->
      @if (p90Cutoff() === f.position) {
        <div class="rk-divider rk-divider--up">
          <span class="rk-divider__bar"></span>
          <span class="rk-divider__label">ZONA DE PROMOCIÓN · P90</span>
          <span class="rk-divider__bar"></span>
        </div>
      }
      @if (firstP10() === f.position) {
        <div class="rk-divider rk-divider--down">
          <span class="rk-divider__bar"></span>
          <span class="rk-divider__label">ZONA DE RIESGO · P10</span>
          <span class="rk-divider__bar"></span>
        </div>
      }
      <div
        class="rk-row"
        [id]="isMe(f) ? 'rk-me-row' : null"
        [class.rk-row--promo]="qualifiesForPromotion(f)"
        [class.rk-row--risk]="inRisk(f)"
        [class.rk-row--me]="isMe(f)"
        role="button"
        tabindex="0"
        (click)="picked.emit(f)"
        (keydown.enter)="picked.emit(f)"
      >
        <span class="rk-row__pos tabular">{{ f.position }}</span>
        <span style="display:flex;align-items:center;gap:0.5rem;min-width:0">
          <app-avatar-sprite label="" class="rk-row__avatar" [config]="f.avatar" [height]="52" />
          <span style="min-width:0">
            <span class="rk-row__name" style="display:block">{{ label(f) }}</span>
            @if (qualifiesForPromotion(f)) {
              <span class="rk-tag rk-tag--promo">PROMOCIÓN</span>
            } @else if (inRisk(f)) {
              <span class="rk-tag rk-tag--risk">RIESGO</span>
            }
            @if (fileNumber(f)) {
              <span class="ui-font" style="font-size:0.7rem;opacity:0.7;display:block">
                Legajo {{ fileNumber(f) }}
              </span>
            }
          </span>
        </span>
        <span class="rk-row__cell">P{{ f.percentile }}</span>
        <span class="rk-row__cell rk-row__lv">Lv {{ f.nodeLevel ?? '—' }}</span>
        <span class="rk-row__xp tabular">{{ f.xpTotal }}</span>
      </div>
    }
  `,
  styles: `
    .rk-tag--promo {
      color: var(--rk-promo);
      text-shadow: 0 0 6px rgba(16, 185, 129, 0.65);
    }
    .rk-tag--risk {
      color: var(--rk-risk);
      text-shadow: 0 0 6px rgba(239, 68, 68, 0.65);
    }

    .rk-divider {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.5rem;
      margin: 0.35rem 0;
    }
    .rk-divider__bar {
      flex: 1;
      height: 2px;
      background: var(--rk-bg3);
    }
    .rk-divider__label {
      flex-shrink: 0;
      white-space: nowrap;
      font-family: var(--font-console);
      font-size: 1rem;
      letter-spacing: 0.12em;
      padding: 0.1rem 0.7rem;
      border: 2px solid var(--rk-bg3);
      background: var(--rk-bg2);
    }
    .rk-divider--up .rk-divider__bar {
      background: var(--rk-promo);
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.55);
    }
    .rk-divider--up .rk-divider__label {
      border-color: var(--rk-promo);
      color: var(--rk-promo);
    }
    .rk-divider--down .rk-divider__bar {
      background: var(--rk-risk);
      box-shadow: 0 0 8px rgba(239, 68, 68, 0.55);
    }
    .rk-divider--down .rk-divider__label {
      border-color: var(--rk-risk);
      color: var(--rk-risk);
    }

    .rk-row,
    .rk-head {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr) 56px 60px 84px;
      align-items: center;
      gap: 0.4rem;
      padding: 0.55rem 0.7rem;
    }
    .rk-head {
      background: var(--rk-bg2);
      border: 2px solid var(--rk-bg3);
      border-bottom-color: var(--rk-cyan);
      font-family: var(--font-title);
      font-size: 0.8rem;
      line-height: 1.5;
      letter-spacing: 0.03em;
      color: var(--rk-cyan);
      text-transform: uppercase;
    }
    .rk-row {
      border: 2px solid var(--rk-bg3);
      border-top: none;
      background: var(--rk-bg2);
      cursor: pointer;
      transition:
        background 0.12s ease,
        border-color 0.12s ease,
        transform 0.12s ease;
    }
    .rk-row:hover {
      background: var(--rk-bg3);
      border-color: var(--rk-cyan);
      transform: translateX(2px);
    }

    .rk-row--risk {
      border-color: var(--rk-risk);
      background: rgba(239, 68, 68, 0.09);
      box-shadow:
        inset 5px 0 0 var(--rk-risk),
        0 0 16px rgba(239, 68, 68, 0.4);
    }

    .rk-row--me {
      border-color: var(--rk-cyan);
      background: var(--rk-bg3);
      box-shadow:
        inset 3px 0 0 var(--rk-cyan),
        0 0 14px rgba(0, 229, 255, 0.25);
    }
    .rk-row--me.rk-row--risk {
      border-color: var(--rk-risk);
      box-shadow:
        inset 5px 0 0 var(--rk-risk),
        0 0 16px rgba(239, 68, 68, 0.4);
    }
    .rk-row__pos {
      font-family: var(--font-title);
      font-size: 0.9rem;
      text-align: center;
      color: var(--rk-ink);
    }
    .rk-row--risk .rk-row__pos {
      color: var(--rk-risk);
    }
    .rk-row--me .rk-row__pos {
      color: var(--rk-cyan);
    }
    .rk-row__name {
      font-family: var(--font-console);
      font-size: 1.15rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--rk-ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .rk-row__cell {
      font-family: var(--font-title);
      font-size: 0.8rem;
      line-height: 1.5;
      text-align: center;
      color: var(--rk-ink);
    }
    .rk-row__lv {
      color: var(--rk-cyan);
    }
    .rk-row__xp {
      text-align: right;
      color: var(--rk-yellow);
      font-family: var(--font-title);
      font-size: 0.85rem;
      line-height: 1.5;
    }

    .rk-row--promo {
      border-color: var(--rk-promo);
      background: rgba(16, 185, 129, 0.09);
      box-shadow:
        inset 5px 0 0 var(--rk-promo),
        0 0 16px rgba(16, 185, 129, 0.4);
    }
    .rk-row--me.rk-row--promo {
      border-color: var(--rk-promo);
      box-shadow:
        inset 5px 0 0 var(--rk-promo),
        0 0 16px rgba(16, 185, 129, 0.4);
    }
    .rk-row--promo .rk-row__pos {
      color: var(--rk-promo);
    }

    .rk-row__avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      overflow: hidden;
      background: var(--rk-bg);
      border: 1px solid var(--rk-bg3);
      flex-shrink: 0;
    }
  `,
})
export class StudentRankingTableComponent {
  readonly view = input.required<StudentRankingView>();
  readonly picked = output<RankingRow | RankingAnonRow>();

  /** Full cohort with scroll — untrimmed (there is no longer a podium absorbing the top). */
  protected readonly rows = computed<ListRow[]>(() => this.view().list);

  /**
   * Position of the first row OUTSIDE P90 — that is where the divider that closes the
   * promotion zone is drawn (it sits between the promoted and the regular ones). -1 if the
   * percentiles are not active.
   */
  protected readonly p90Cutoff = computed(() =>
    this.view().cutoffs ? (this.view().list.find(f => f.zone !== 'p90')?.position ?? -1) : -1,
  );

  /** Position of the first row in the P10 zone, for the risk divider. */
  protected readonly firstP10 = computed(
    () => this.view().list.find(f => f.zone === 'p10')?.position ?? -1,
  );

  /** RF-RNK-05: P90 + 0 historical lost lives + 100 % of mandatory items. */
  protected qualifiesForPromotion(f: ListRow): boolean {
    return isCandidatePromotion(f);
  }

  /** RF-RNK-06: P10 + unfinished mandatory items. */
  protected inRisk(f: ListRow): boolean {
    return inRiskRegularity(f);
  }

  protected isMe(f: ListRow): boolean {
    return isIdentified(f);
  }

  protected label(f: ListRow): string {
    return isIdentified(f) ? `${f.name} ${f.lastName} · vos` : f.pseudonym;
  }

  protected fileNumber(f: ListRow): string {
    return isIdentified(f) ? f.fileNumber : '';
  }
}
