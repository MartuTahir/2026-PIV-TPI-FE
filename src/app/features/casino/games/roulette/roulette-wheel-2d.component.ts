import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { RouletteColor } from '../../data-access/casino-play.models';
import {
  EUROPEAN_WHEEL_ORDER,
  ROULETTE_POCKET_COUNT,
  pocketIndex,
  rouletteColorOf,
} from './roulette-wheel.model';

interface Wheel2dPocket {
  readonly number: number;
  readonly color: RouletteColor;
  readonly path: string;
  readonly textX: number;
  readonly textY: number;
  readonly textRotation: number;
}

const CENTER = 160;
const OUTER_R = 146;
const INNER_R = 92;
const LABEL_R = 122;

function buildWheel2dPockets(): readonly Wheel2dPocket[] {
  const stepDeg = 360 / ROULETTE_POCKET_COUNT;
  return EUROPEAN_WHEEL_ORDER.map((number, idx) => {
    const startDeg = idx * stepDeg - stepDeg / 2 - 90;
    const endDeg = idx * stepDeg + stepDeg / 2 - 90;
    const midDeg = idx * stepDeg - 90;

    const startRad = (startDeg * Math.PI) / 180;
    const endRad = (endDeg * Math.PI) / 180;
    const midRad = (midDeg * Math.PI) / 180;

    const x1 = CENTER + OUTER_R * Math.cos(startRad);
    const y1 = CENTER + OUTER_R * Math.sin(startRad);
    const x2 = CENTER + OUTER_R * Math.cos(endRad);
    const y2 = CENTER + OUTER_R * Math.sin(endRad);
    const x3 = CENTER + INNER_R * Math.cos(endRad);
    const y3 = CENTER + INNER_R * Math.sin(endRad);
    const x4 = CENTER + INNER_R * Math.cos(startRad);
    const y4 = CENTER + INNER_R * Math.sin(startRad);

    const path = [
      `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${OUTER_R} ${OUTER_R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
      `A ${INNER_R} ${INNER_R} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
      'Z',
    ].join(' ');

    return {
      number,
      color: rouletteColorOf(number),
      path,
      textX: Number((CENTER + LABEL_R * Math.cos(midRad)).toFixed(2)),
      textY: Number((CENTER + LABEL_R * Math.sin(midRad)).toFixed(2)),
      textRotation: Number((idx * stepDeg).toFixed(2)),
    };
  });
}

const WHEEL_2D_POCKETS = buildWheel2dPockets();

/**
 * Accessible 2D European single-zero roulette wheel fallback shown when WebGL is unavailable.
 * Uses CSS tokens exclusively and honors `prefers-reduced-motion`.
 */
@Component({
  selector: 'app-roulette-wheel-2d',
  imports: [GenericBadge, TPipe],
  templateUrl: './roulette-wheel-2d.component.html',
  styleUrl: './roulette-wheel-2d.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouletteWheel2dComponent {
  /** Number returned by the server for the latest spin, or `null` before the first spin. */
  readonly winningNumber = input<number | null>(null);

  /** Color of `winningNumber`, or `null` before the first spin. */
  readonly winningColor = input<RouletteColor | null>(null);

  /** True while the spin animation is in progress. */
  readonly spinning = input(false);

  /** Monotonic spin counter so every new spin advances multiple full revolutions. */
  readonly spinGeneration = input(0);

  protected readonly pockets = WHEEL_2D_POCKETS;

  /** Target rotation in degrees that aligns `winningNumber` under the top pointer. */
  protected readonly rotorTransform = computed(() => {
    const target = this.winningNumber();
    const gen = this.spinGeneration();
    if (target === null) {
      return `rotate(${gen * 360}deg)`;
    }
    const idx = pocketIndex(target);
    const pocketDeg = (idx * 360) / ROULETTE_POCKET_COUNT;
    const totalDeg = gen * 1080 - pocketDeg;
    return `rotate(${totalDeg.toFixed(2)}deg)`;
  });

  protected readonly winningColorKey = computed(() => {
    const color = this.winningColor();
    if (color === 'GREEN') return 'casino.roulette.colors.green';
    if (color === 'RED') return 'casino.roulette.colors.red';
    return 'casino.roulette.colors.black';
  });

  protected readonly winningBadgeTone = computed<'success' | 'danger' | 'neutral'>(() => {
    const color = this.winningColor();
    if (color === 'GREEN') return 'success';
    if (color === 'RED') return 'danger';
    return 'neutral';
  });
}
