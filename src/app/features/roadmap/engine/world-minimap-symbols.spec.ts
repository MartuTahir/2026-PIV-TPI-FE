import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { GenericIcon } from '@2026-p4-fe/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorldMinimapRenderer } from './world-minimap-renderer';
import { genOrganicSectionWorld } from '../domain/world-gen/organic-world';
import type { MinimapPoint } from '../domain/world-minimap';

describe('minimap symbols match the legend', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses the legend star path at both marker sizes instead of replacing it with a dot', () => {
    const legend = TestBed.createComponent(GenericIcon);
    legend.componentRef.setInput('name', 'star');
    legend.componentRef.setInput('rendering', 'line');
    legend.detectChanges();
    const nodes = legend.componentInstance.lineNodes();
    const path = vi.fn(
      class {
        addPath = vi.fn();
      },
    );
    vi.stubGlobal('Path2D', path);
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      stroke: vi.fn<(path?: Path2D) => void>(),
      fill: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
    };
    const canvas = document.createElement('canvas');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return this === canvas ? (ctx as unknown as CanvasRenderingContext2D) : null;
    });
    const renderer = new WorldMinimapRenderer(
      canvas,
      genOrganicSectionWorld(
        {
          id: 'symbols',
          title: 'Map',
          description: '',
          order: 1,
          biome: 'japan',
          modules: [],
        },
        'course',
      ),
      2,
      Math.sqrt(3),
    );
    const symbols = renderer as unknown as {
      setSymbols?: (
        sources: readonly {
          kind: 'challenge';
          color: string;
          filled: boolean;
          stroked: boolean;
          nodes: typeof nodes;
        }[],
      ) => void;
      drawPoint(point: MinimapPoint, selected: null, compact: boolean): void;
    };
    expect(typeof symbols.setSymbols).toBe('function');
    const sources = [
      { kind: 'challenge' as const, color: '#ffd365', filled: false, stroked: true, nodes },
    ];
    symbols.setSymbols!(sources);
    const compiled = path.mock.calls.length;
    symbols.setSymbols!(sources);
    expect(path.mock.calls).toHaveLength(compiled);
    const point: MinimapPoint = {
      id: 'node',
      kind: 'challenge',
      x: 0,
      z: 0,
      title: '',
      locked: false,
    };
    symbols.drawPoint(point, null, false);
    symbols.drawPoint(point, null, true);
    expect(path).toHaveBeenCalledWith(nodes[0][1]['d']);
    expect(ctx.stroke).toHaveBeenCalled();
    expect(new Set(ctx.stroke.mock.calls.map(call => call[0])).size).toBe(1);
    expect(ctx.arc).not.toHaveBeenCalled();
  });
});
