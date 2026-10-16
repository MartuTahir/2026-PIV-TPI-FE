import { Component, computed, HostListener, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { of, switchMap } from 'rxjs';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { RankingDataPort } from '../../data-access/ranking-data.port';
import { RankingAnonRow, RankingRow } from '../../data-access/ranking.models';
import { RankingDetailComponent } from '../ranking-detail/ranking-detail.component';
import { RankingThemeComponent } from '../ranking-theme/ranking-theme.component';
import { StaffRankingTableComponent } from '../staff-ranking-table/staff-ranking-table.component';
import { StudentRankingTableComponent } from '../student-ranking-table/student-ranking-table.component';

/**
 * Arcade cabinet of the ranking (E8). Asks the `RankingDataPort` for the view and shows the one that
 * corresponds to the session role (the adapter already trimmed it — nothing is filtered here):
 *  - ALUMNO  → unified anonymized list, own row and P90/P10 cutoffs (RF-RNK-03).
 *  - PROFESOR → full identified table to audit the closing (RF-RNK-10).
 * Clicking a row opens the detail with the visibility that row already carries (RF-RNK-07).
 */
@Component({
  selector: 'app-ranking-panel',
  imports: [
    RankingThemeComponent,
    StudentRankingTableComponent,
    StaffRankingTableComponent,
    RankingDetailComponent,
    GenericEmptyState,
    TPipe,
  ],
  host: { class: 'rk-scope' },
  template: `
    <app-ranking-theme />
    <div
      class="rk-backdrop"
      [class.rk-backdrop--inline]="inline()"
      role="presentation"
      (click)="$event.target === $event.currentTarget && closed.emit()"
    >
      <aside
        class="rk-cabinet"
        [attr.role]="inline() ? 'region' : 'dialog'"
        [attr.aria-modal]="inline() ? null : true"
        aria-label="Ranking de la cohorte"
      >
        @if (!selection() && !inline()) {
          <button
            class="rk-close"
            (click)="closed.emit()"
            aria-label="Cerrar (ESC)"
            title="Cerrar (ESC)"
          >
            ✕
          </button>
        }

        @if (selection()) {
          <header class="rk-marquee rk-marquee--back">
            <button class="rk-chip rk-marquee__back" (click)="selection.set(null)">VOLVER</button>
            <span class="rk-marquee__word">INFO</span>
          </header>
        } @else {
          <header class="rk-marquee">
            <span class="rk-marquee__word">RANKING</span>
          </header>
        }

        <div class="rk-screen">
          @if (!courseId()) {
            <generic-empty-state
              role="alert"
              aria-live="polite"
              [title]="'ranking.panel.noCourseTitle' | t"
              [description]="'ranking.panel.noCourseDescription' | t"
            />
          } @else if (loading()) {
            <p
              class="console-font rk-neon-success"
              style="text-align:center;font-size:1.4rem;letter-spacing:0.2em;padding:3rem 0"
            >
              CONECTANDO
              <span class="rk-blink">…</span>
            </p>
          } @else if (view(); as v) {
            @if (selection(); as sel) {
              <app-ranking-detail [row]="sel" [total]="totalEnrolled()" />
            } @else if (v.role === 'STUDENT') {
              <app-student-ranking-table [view]="v" (picked)="selection.set($event)" />
            } @else {
              <app-staff-ranking-table [view]="v" (picked)="selection.set($event)" />
            }
          } @else {
            <p
              class="console-font"
              style="color:var(--rk-magenta);text-align:center;padding:2rem 0"
            >
              SIN DATOS
            </p>
          }
        </div>

        <footer class="rk-deck">
          @if (!selection() && viewStudentWithMe(); as me) {
            <button
              class="rk-deck__text rk-deck__text--btn rk-neon-success"
              (click)="scrollToMyRow()"
              title="Ir a tu fila en la lista"
            >
              &#9654; IR A TU POSICIÓN · {{ pad(me.position) }}/{{ totalEnrolled() }}
            </button>
          } @else {
            <span class="rk-deck__text rk-neon-success">INSERT COIN · PRESS START</span>
          }
          <span style="display:flex;gap:0.55rem;flex-shrink:0">
            @if (!inline()) {
              <button
                class="rk-btn-round rk-btn-round--b"
                (click)="closed.emit()"
                aria-label="Cerrar"
                title="Cerrar"
              ></button>
            }
          </span>
        </footer>
      </aside>
    </div>
  `,
  styles: `
    .rk-blink {
      animation: rk-blink 1s steps(2, start) infinite;
    }
    @keyframes rk-blink {
      50% {
        opacity: 0.15;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .rk-blink {
        animation: none;
      }
    }
    .rk-neon-success {
      color: var(--rk-green);
      text-shadow:
        0 0 4px var(--rk-green),
        0 0 12px rgba(16, 185, 129, 0.4);
    }

    .rk-backdrop {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2.5vh 2vw;
      background: rgba(5, 4, 12, 0.55);
      backdrop-filter: blur(4px);
      animation: rk-fade 0.22s ease;
    }

    .rk-cabinet {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(660px, 96vw);
      max-height: 92vh;
      padding: 10px;
      font-family: var(--font-console);
      background: var(--rk-bg);
      border: 2px solid var(--rk-bg3);
      border-radius: 16px;
      box-shadow:
        inset 0 -5px 0 rgba(0, 0, 0, 0.35),
        0 18px 50px rgba(0, 0, 0, 0.55),
        0 0 44px rgba(184, 92, 246, 0.32);
      overflow: hidden;
      animation: rk-enter 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .rk-marquee {
      position: relative;
      z-index: 3;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: center;
      justify-content: center;
      padding: 0.8rem 3rem;
      border: 2px solid var(--rk-bg3);
      border-radius: 10px;
      background: var(--rk-bg2);
      box-shadow: inset 0 0 22px rgba(0, 0, 0, 0.35);
    }

    .rk-marquee--back {
      flex-direction: row;
    }
    .rk-marquee__back {
      position: absolute;
      left: 0.8rem;
      top: 50%;
      transform: translateY(-50%);
    }
    .rk-marquee__word {
      margin: 0;
      font-family: var(--font-title);
      font-size: clamp(1rem, 4.2vw, 1.55rem);
      line-height: 1;
      letter-spacing: 0.08em;
      color: var(--rk-cyan);
      text-shadow:
        2px 2px 0 var(--rk-bg),
        0 0 12px rgba(255, 46, 147, 0.5),
        0 0 22px rgba(0, 229, 255, 0.4);
    }
    .rk-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-family: var(--font-title);
      font-size: 0.44rem;
      letter-spacing: 0.08em;
      color: var(--rk-ink);
      background: var(--rk-bg3);
      border: 2px solid var(--rk-cyan);
      border-radius: 2px;
      padding: 0.45rem 0.65rem;
      cursor: pointer;
      transition:
        box-shadow 0.12s ease,
        transform 0.12s ease;
    }
    .rk-chip:hover {
      box-shadow: 0 0 12px rgba(0, 229, 255, 0.4);
      transform: translateY(1px);
    }

    .rk-marquee__back:hover {
      transform: translateY(calc(-50% + 1px));
    }

    .rk-screen {
      position: relative;
      z-index: 1;
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 1.2rem 1rem 1rem;
      border: 2px solid #05040c;
      border-radius: 10px;
      background: var(--rk-bg);
      box-shadow: inset 0 0 38px rgba(0, 0, 0, 0.45);
      scrollbar-width: none;
    }
    .rk-screen::-webkit-scrollbar {
      display: none;
    }

    .rk-deck {
      position: relative;
      z-index: 3;
      display: flex;
      align-items: center;
      gap: 0.9rem;
      padding: 0.5rem 0.95rem;
      border: 2px solid var(--rk-bg3);
      border-radius: 10px;
      background: var(--rk-bg2);
      box-shadow:
        inset 0 2px 0 rgba(255, 255, 255, 0.05),
        inset 0 -4px 10px rgba(0, 0, 0, 0.35);
    }
    .rk-deck__text {
      flex: 1;
      text-align: center;
      font-family: var(--font-title);
      font-size: 0.44rem;
      letter-spacing: 0.16em;
    }

    .rk-deck__text--btn {
      border: 2px solid currentColor;
      border-radius: 4px;
      padding: 0.4rem 0.5rem;
      background: transparent;
      cursor: pointer;
      transition:
        background 0.15s ease,
        box-shadow 0.15s ease,
        transform 0.1s ease;
    }
    .rk-deck__text--btn:hover {
      background: rgba(16, 185, 129, 0.12);
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.45);
    }
    .rk-deck__text--btn:active {
      transform: translateY(1px);
    }
    .rk-deck__text--btn:focus-visible {
      outline: 2px solid var(--rk-yellow);
      outline-offset: 2px;
    }
    .rk-btn-round {
      width: 18px;
      height: 18px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid rgba(0, 0, 0, 0.5);
      cursor: pointer;
      transition:
        transform 0.1s ease,
        filter 0.12s ease;
    }
    .rk-btn-round:hover {
      transform: translateY(1px) scale(1.08);
      filter: brightness(1.15);
    }
    .rk-btn-round--b {
      background: radial-gradient(circle at 34% 30%, #ffe79a, #ffd60a 55%, #a9760c);
      box-shadow: 0 0 8px rgba(255, 214, 10, 0.55);
    }

    .rk-close {
      position: absolute;
      top: 0.8rem;
      right: 0.8rem;
      z-index: 10;
      width: 2.3rem;
      height: 2.3rem;
      border: 2px solid var(--rk-magenta);
      border-radius: 50%;
      background: var(--rk-bg2);
      cursor: pointer;
      box-shadow: 0 0 10px rgba(255, 46, 147, 0.5);
      transition: transform 0.15s ease;
    }
    .rk-close:hover {
      transform: scale(1.12);
      box-shadow: 0 0 16px rgba(255, 46, 147, 0.7);
    }
    @keyframes rk-fade {
      from {
        opacity: 0;
      }
    }
    @keyframes rk-enter {
      from {
        opacity: 0;
        transform: scale(0.9) translateY(20px);
      }
    }
    .rk-backdrop--inline {
      position: static;
      padding: 0;
      background: none;
      backdrop-filter: none;
      animation: none;
    }
    .rk-backdrop--inline .rk-cabinet {
      width: 100%;
      max-height: none;
      margin-inline: auto;
    }
  `,
})
export class RankingPanelComponent {
  readonly closed = output<void>();

  /** Course whose ranking is displayed. */
  readonly courseId = input.required<string>();

  /** Draws the cabinet in the flow of the page (no backdrop, no close buttons) instead of as a modal. */
  readonly inline = input(false);

  private readonly data = inject(RankingDataPort);

  protected readonly view = toSignal(
    toObservable(this.courseId).pipe(switchMap(id => (id ? this.data.getRanking(id) : of(null)))),
  );
  protected readonly loading = computed(() => !!this.courseId() && this.view() === undefined);
  protected readonly selection = signal<RankingRow | RankingAnonRow | null>(null);

  protected readonly viewStudentWithMe = computed(() => {
    const v = this.view();
    return v?.role === 'STUDENT' ? v.me : null;
  });
  protected readonly totalEnrolled = computed(() => this.view()?.totalEnrolled ?? 0);

  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  protected scrollToMyRow(): void {
    const ir = (): void =>
      document.getElementById('rk-me-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (this.selection()) {
      this.selection.set(null); // go back to the table if we came from the detail
      setTimeout(ir, 60);
    } else {
      ir();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.selection()) {
      this.selection.set(null);
    } else {
      this.closed.emit();
    }
  }
}
