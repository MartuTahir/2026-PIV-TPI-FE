import type { EChartsOption } from 'echarts';

import type { CodePoint, ExternalInsertion, FocusAbsence } from './evidence-work-profile';

/** The words the chart prints, already translated, so the options stay free of the i18n service. */
export interface WorkProfileLabels {
  readonly lines: string;
  readonly paste: string;
  readonly insertion: string;
  readonly absence: string;
}

/**
 * The code of the attempt as a running line count over time, with each paste and block inserted at once
 * marked by a vertical line and each absence from the app shaded. The marks and the shading are also
 * listed as text next to the chart, so nothing is readable by color alone.
 */
export function workProfileOptions(
  points: readonly CodePoint[],
  insertions: readonly ExternalInsertion[],
  absences: readonly FocusAbsence[],
  labels: WorkProfileLabels,
): EChartsOption {
  const lastMs = points.length ? points[points.length - 1].atMs : 0;
  return {
    animation: false,
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: 'var(--tpi-surface)',
      borderColor: 'var(--tpi-border)',
      textStyle: { color: 'var(--tpi-text)' },
    },
    xAxis: { type: 'time', axisLabel: { color: 'var(--tpi-text-secondary)' } },
    yAxis: {
      type: 'value',
      min: 0,
      name: labels.lines,
      axisLabel: { color: 'var(--tpi-text-secondary)' },
    },
    series: [
      {
        id: 'work-profile-code',
        name: labels.lines,
        type: 'line',
        step: 'end',
        showSymbol: true,
        symbolSize: 7,
        data: lastPerInstant(points).map(point => ({
          value: [point.atMs, point.lines],
          eventId: point.eventId,
        })),
        itemStyle: { color: 'var(--evidence-sky)' },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { type: 'dashed', color: 'var(--evidence-pink)' },
          data: insertions.map(mark => ({
            xAxis: mark.atMs,
            name: mark.type === 'EDITOR_PASTE' ? labels.paste : labels.insertion,
          })),
        },
        markArea: {
          silent: true,
          itemStyle: { color: 'var(--evidence-orange)', opacity: 0.18 },
          data: absences.map(absence => [
            { xAxis: absence.fromMs, name: labels.absence },
            { xAxis: absence.toMs ?? Math.max(lastMs, absence.fromMs) },
          ]),
        },
      },
    ],
  };
}

/** One point per instant, the last of each: edits in the same millisecond would stack in the tooltip. */
function lastPerInstant(points: readonly CodePoint[]): readonly CodePoint[] {
  return points.filter((point, index) => points[index + 1]?.atMs !== point.atMs);
}
