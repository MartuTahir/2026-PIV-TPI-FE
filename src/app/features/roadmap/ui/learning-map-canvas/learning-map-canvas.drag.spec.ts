import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { LayoutResult } from '../../domain/map-layout/map-layout';
import {
  LearningMapCanvasComponent,
  type LearningMapConnection,
  type LearningMapNode,
} from './learning-map-canvas.component';

const node = (id: string): LearningMapNode => ({
  id,
  name: id,
  typeLabel: 'Desafío',
  glyph: '🧠',
  landmark: false,
  optional: false,
  summary: '',
  draft: false,
});

/** Fires a pointer event with the fields the canvas reads (jsdom has no full PointerEvent). */
function pointer(target: Element, type: string, clientX: number, clientY: number): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    button: 0,
  });
  Object.defineProperty(event, 'pointerId', { value: 7 });
  target.dispatchEvent(event);
}

describe('LearningMapCanvasComponent relation drag (stage by stage)', () => {
  let fixture: ComponentFixture<LearningMapCanvasComponent>;
  let emitted: LearningMapConnection[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(LearningMapCanvasComponent);
    fixture.componentRef.setInput('units', [
      { id: 'u1', name: 'U1', icon: '🌲', accent: 'success', nodes: [node('A'), node('B')] },
    ]);
    fixture.componentRef.setInput('connectMode', true);
    emitted = [];
    fixture.componentInstance.connect.subscribe(value => emitted.push(value));
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const layout = (): LayoutResult =>
    (fixture.componentInstance as unknown as { layout: () => LayoutResult }).layout();
  // jsdom has no layout: the viewport sits at (0, 0) and the camera starts at (0, 0, 1),
  // so screen and world coordinates coincide here.
  const centre = (id: string): { x: number; y: number } => {
    const rect = layout().nodes.get(id)!;
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };

  it('STEP 1–5: handle down, move off the handle, preview, target B, up returns A + B', () => {
    const handle = host().querySelector<HTMLElement>('[data-handle]');
    const viewport = host().querySelector<HTMLElement>('.viewport')!;
    // STEP 1: the handle exists in connect mode and pointerdown starts the drag.
    expect(handle).not.toBeNull();
    const a = centre('A');
    pointer(handle!, 'pointerdown', a.x + 100, a.y);
    fixture.detectChanges();
    expect(viewport.classList.contains('is-linking')).toBe(true);

    // STEP 2–3: moving away from the handle keeps the drag and draws the preview.
    pointer(viewport, 'pointermove', a.x + 150, a.y + 40);
    fixture.detectChanges();
    expect(host().querySelector('path.preview-link')).not.toBeNull();

    // STEP 4: over B, B becomes the drop target.
    const b = centre('B');
    pointer(viewport, 'pointermove', b.x, b.y);
    fixture.detectChanges();
    const cardB = host().querySelector<HTMLElement>('button[data-node="B"]')!;
    expect(cardB.classList.contains('is-drop-target')).toBe(true);
    expect(cardB.getAttribute('data-drop')).toBe('valid');

    // STEP 5: pointerup emits A → B and ends the drag.
    pointer(viewport, 'pointerup', b.x, b.y);
    fixture.detectChanges();
    expect(emitted.map(({ from, to }) => ({ from, to }))).toEqual([{ from: 'A', to: 'B' }]);
    expect(viewport.classList.contains('is-linking')).toBe(false);
  });

  it('cancels without emitting when dropped on empty space, or with Escape', () => {
    const handle = host().querySelector<HTMLElement>('[data-handle]')!;
    const viewport = host().querySelector<HTMLElement>('.viewport')!;
    const a = centre('A');
    pointer(handle, 'pointerdown', a.x, a.y);
    pointer(viewport, 'pointermove', -500, -500);
    pointer(viewport, 'pointerup', -500, -500);
    pointer(handle, 'pointerdown', a.x, a.y);
    viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(viewport.classList.contains('is-linking')).toBe(false);
  });
});
