import type { MinimapPoint } from '../domain/world-minimap';

export const MINIMAP_SYMBOLS = [
  { kind: 'npc', icon: 'chat', color: '#66dced' },
  { kind: 'market', icon: 'bag', color: '#92df6d' },
  { kind: 'challenge', icon: 'star', color: '#ffd365' },
  { kind: 'content', icon: 'book', color: '#9dc9ff' },
  { kind: 'portal', icon: 'globe', color: '#d4a0ff' },
  { kind: 'castle', icon: 'home', color: '#f0dbc1' },
  { kind: 'reward', icon: 'chest', color: '#f0ad68' },
] as const;

export const MINIMAP_STATUS_SYMBOLS = [
  { kind: 'locked', icon: 'lock', color: '#bac2c5' },
  { kind: 'completed', icon: 'check', color: '#ffffff' },
] as const;

export const MINIMAP_INK = '#101923';
type SymbolKind = MinimapPoint['kind'] | 'locked' | 'completed';

export interface MinimapSymbolSource {
  kind: SymbolKind;
  color: string;
  filled: boolean;
  stroked: boolean;
  /** The actual GenericIcon geometry used by the legend, on its 24-unit grid. */
  nodes: readonly (readonly [
    'path' | 'circle' | 'rect' | 'polyline',
    Readonly<Record<string, string>>,
  ])[];
}

/** Compile the library's icon geometry only when the legend or appearance changes. */
export class MinimapSymbolAtlas {
  private sources: readonly MinimapSymbolSource[] | null = null;
  private readonly glyphs = new Map<SymbolKind, { source: MinimapSymbolSource; path: Path2D }>();

  setSources(sources: readonly MinimapSymbolSource[]): void {
    if (sources === this.sources) return;
    this.sources = sources;
    this.glyphs.clear();
    for (const source of sources) {
      const path = new Path2D();
      for (const [tag, attrs] of source.nodes) {
        const node = new Path2D(tag === 'path' ? attrs['d'] : undefined);
        const n = (name: string): number => Number(attrs[name] ?? 0);
        if (tag === 'circle') node.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2);
        else if (tag === 'rect') {
          const rx = n('rx'),
            ry = n('ry');
          if (rx || ry)
            node.roundRect(n('x'), n('y'), n('width'), n('height'), { x: rx || ry, y: ry || rx });
          else node.rect(n('x'), n('y'), n('width'), n('height'));
        } else if (tag === 'polyline') {
          const points = (attrs['points'] ?? '')
            .trim()
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(Number);
          for (let i = 0; i + 1 < points.length; i += 2) {
            if (i === 0) node.moveTo(points[i], points[i + 1]);
            else node.lineTo(points[i], points[i + 1]);
          }
        }
        path.addPath(node);
      }
      this.glyphs.set(source.kind, { source, path });
    }
  }

  draw(ctx: CanvasRenderingContext2D, kind: SymbolKind, size: number, color?: string): void {
    const glyph = this.glyphs.get(kind);
    if (!glyph) return;
    ctx.save();
    ctx.scale(size / 24, size / 24);
    ctx.translate(-12, -12);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // A dark halo keeps the same thin icon legible over terrain, vegetation and roads.
    ctx.strokeStyle = MINIMAP_INK;
    ctx.lineWidth = glyph.source.stroked ? 5 : 3;
    ctx.stroke(glyph.path);
    ctx.fillStyle = color ?? glyph.source.color;
    ctx.strokeStyle = color ?? glyph.source.color;
    if (glyph.source.filled) ctx.fill(glyph.path);
    if (glyph.source.stroked) {
      ctx.lineWidth = 1.75;
      ctx.stroke(glyph.path);
    }
    ctx.restore();
  }
}
