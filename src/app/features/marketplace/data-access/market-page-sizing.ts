import {
  DestroyRef,
  ElementRef,
  Signal,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';

import { ViewMode } from '@2026-p4-fe/ui';

import {
  fitGridColumns,
  marketCardPageSizeOptions,
  marketPageSizeOptions,
} from './market-page-size';

/** The auto-fill grid of a cards view, as its stylesheet lays it out. */
export interface MarketGridTrack {
  /** Narrowest track of the grid, in rem (`minmax(min(100%, 20rem), 1fr)` is 20). */
  readonly minTrackRem: number;
  /** Gap of the grid: the spacing custom property it uses (`--space-3`) or a length in rem. */
  readonly gap: string | number;
  /** Columns assumed until the grid is measured (and where nothing measures, as in tests). */
  readonly columns: number;
}

/**
 * Columns of the host's auto-fill grid, kept in step with the width of the page. The host must be
 * as wide as the grid. Call it from an injection context.
 */
export function injectGridColumns(grid: MarketGridTrack): Signal<number> {
  const columns = signal(grid.columns);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroyRef = inject(DestroyRef);
  afterNextRender(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const measure = (): void => {
      const style = getComputedStyle(host);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const gap = gapPx(grid.gap, style, rem);
      columns.set(fitGridColumns(host.clientWidth, grid.minTrackRem * rem, gap));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    measure();
    destroyRef.onDestroy(() => observer.disconnect());
  });
  return columns.asReadonly();
}

function gapPx(gap: string | number, style: CSSStyleDeclaration, rem: number): number {
  if (typeof gap === 'number') return gap * rem;
  const value = style.getPropertyValue(gap).trim();
  const unit = value.endsWith('rem')
    ? rem
    : value.endsWith('em')
      ? parseFloat(style.fontSize) || rem
      : 1;
  const parsed = parseFloat(value) * unit;
  return Number.isFinite(parsed) ? parsed : 0.75 * rem;
}

export interface MarketPageSizing {
  /** What the pager offers in the current view. */
  readonly options: Signal<number[]>;
  /** The size picked in the current view (the smallest option until one is picked). */
  readonly size: Signal<number>;
  /** Picks one of `options`; false (and nothing changes) for any other size. */
  pick(size: number): boolean;
}

/**
 * Page size of a market list with a cards and a list view. The list offers `listSize` and its
 * multiples; the cards offer whole rows of the grid (see `marketCardPageSizeOptions`). The pick is
 * kept as the option's index, so it survives the columns changing when the window is resized.
 * Call it from an injection context.
 */
export function injectMarketPageSizing(
  view: () => ViewMode,
  listSize: number,
  grid: MarketGridTrack,
): MarketPageSizing {
  const columns = injectGridColumns(grid);
  const options = computed(() =>
    view() === 'list' ? marketPageSizeOptions(listSize) : marketCardPageSizeOptions(columns()),
  );
  const picked = signal<Partial<Record<ViewMode, number>>>({});
  return {
    options,
    size: computed(() => options()[picked()[view()] ?? 0]),
    pick: (size): boolean => {
      const index = options().indexOf(size);
      if (index < 0) return false;
      picked.update(current => ({ ...current, [view()]: index }));
      return true;
    },
  };
}
