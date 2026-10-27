import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MascotComponent } from './mascot.component';

describe('MascotComponent', () => {
  let fixture: ComponentFixture<MascotComponent>;
  let host: HTMLElement;

  const pupils = (): SVGGElement => host.querySelector('.m-pupil-g')!;
  const head = (): SVGGElement => host.querySelector('.m-head')!;

  /** The x offset (px) of a `translate(x, y)` transform. */
  function offsetX(element: SVGGElement): number {
    return parseFloat(/translate\((-?[\d.]+)px/.exec(element.style.transform)?.[1] ?? 'NaN');
  }

  /** The y offset (px) of a `translate(x, y)` transform. */
  function offsetY(element: SVGGElement): number {
    return parseFloat(
      /translate\(-?[\d.]+px,\s*(-?[\d.]+)px\)/.exec(element.style.transform)?.[1] ?? 'NaN',
    );
  }

  function stubRect(element: Element, rect: Partial<DOMRect>): void {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      ...rect,
    } as DOMRect);
  }

  function create(): void {
    fixture = TestBed.createComponent(MascotComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    // The body is centered on the origin, so pointer coordinates are offsets from its center.
    stubRect(host.querySelector('.m-body')!, {
      left: -50,
      top: -50,
      width: 100,
      height: 100,
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('exposes the LLM moods as attributes', () => {
    create();
    for (const mood of ['thinking', 'offline'] as const) {
      fixture.componentRef.setInput('mood', mood);
      fixture.detectChanges();
      expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe(mood);
    }
  });

  it('starts in the idle mood and has the three thinking dots ready', () => {
    create();
    expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe('idle');
    expect(host.querySelectorAll('.m-dots circle')).toHaveLength(3);
  });

  it('goes back to idle after an LLM mood', () => {
    create();
    for (const mood of ['thinking', 'offline', 'idle'] as const) {
      fixture.componentRef.setInput('mood', mood);
      fixture.detectChanges();
    }
    expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe('idle');
  });

  it('exposes its mood and the hanging pose as attributes', () => {
    create();
    expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe('idle');
    expect(host.querySelector('[data-pose]')).toBeNull();

    fixture.componentRef.setInput('mood', 'shy');
    fixture.componentRef.setInput('hanging', true);
    fixture.detectChanges();

    expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe('shy');
    expect(host.querySelector('[data-pose]')?.getAttribute('data-pose')).toBe('hang');
  });

  it('turns its eyes towards the pointer and settles', () => {
    create();

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 0 }));
    vi.advanceTimersByTime(2000);

    expect(offsetX(pupils())).toBeCloseTo(7, 1);
    expect(offsetY(pupils())).toBeCloseTo(0, 1);
    expect(
      parseFloat(/rotate\((-?[\d.]+)deg/.exec(head().style.transform)?.[1] ?? 'NaN'),
    ).toBeCloseTo(5, 0);
  });

  it('tracks pointer coordinates in every direction and centres at rest on its own centre', () => {
    create();
    // Place the mascot inside a dialog/scrolled viewport at (300..400, 200..300) -> centre (350, 250).
    stubRect(host.querySelector('.m-body')!, {
      left: 300,
      top: 200,
      width: 100,
      height: 100,
    });

    // Pointer to the left and above the mascot centre.
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 90, clientY: -10 }));
    vi.advanceTimersByTime(2000);
    expect(offsetX(pupils())).toBeLessThan(-4);
    expect(offsetY(pupils())).toBeLessThan(-3);

    // Pointer to the right and below the mascot centre.
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 610, clientY: 510 }));
    vi.advanceTimersByTime(2000);
    expect(offsetX(pupils())).toBeGreaterThan(4);
    expect(offsetY(pupils())).toBeGreaterThan(3);

    // Pointer right on the mascot centre returns the gaze to rest.
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 350, clientY: 250 }));
    vi.advanceTimersByTime(2000);
    expect(pupils().style.transform).toBe('');
    expect(head().style.transform).toBe('');
  });

  it('ignores pointer moves while detached or unmeasured so it stays centred when shown', () => {
    create();
    stubRect(host.querySelector('.m-body')!, {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    });

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 400 }));
    vi.advanceTimersByTime(2000);

    expect(pupils().style.transform).toBe('');
    expect(head().style.transform).toBe('');
  });

  it('looks less far when the pointer is close to it', () => {
    create();

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 130, clientY: 0 }));
    vi.advanceTimersByTime(2000);

    expect(offsetX(pupils())).toBeCloseTo(3.5, 1);
  });

  it('follows the end of the text typed in a field', () => {
    create();
    const field = document.createElement('input');
    field.value = 'a'.repeat(22);
    stubRect(field, { left: 100, top: -10, width: 148, height: 20 });

    fixture.componentInstance.lookAtField(field);
    vi.advanceTimersByTime(2000);

    // 22 characters reach the right edge of the field: far to the right of the mascot.
    expect(offsetX(pupils())).toBeGreaterThan(5);
  });

  it('marks itself inline so its resting hands do not cover the content below', () => {
    create();
    expect(host.querySelector('[data-inline]')).toBeNull();

    fixture.componentRef.setInput('inline', true);
    fixture.detectChanges();

    expect(host.querySelector('svg')?.hasAttribute('data-inline')).toBe(true);
  });

  it('renders when it is created already switched off', () => {
    fixture = TestBed.createComponent(MascotComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('mood', 'offline');

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(host.querySelector('[data-mood]')?.getAttribute('data-mood')).toBe('offline');
  });

  it('keeps following the pointer while thinking', () => {
    create();
    fixture.componentRef.setInput('mood', 'thinking');
    fixture.detectChanges();

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 0 }));
    vi.advanceTimersByTime(2000);

    expect(offsetX(pupils())).toBeCloseTo(7, 1);
  });

  it('stops following the pointer and resets inline transforms while switched off', () => {
    create();
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 0 }));
    vi.advanceTimersByTime(2000);
    expect(offsetX(pupils())).toBeCloseTo(7, 1);

    fixture.componentRef.setInput('mood', 'offline');
    fixture.detectChanges();
    expect(pupils().style.transform).toBe('');
    expect(head().style.transform).toBe('');

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 0 }));
    vi.advanceTimersByTime(2000);

    expect(pupils().style.transform).toBe('');
  });

  it('does not move when the user prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    create();

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 0 }));
    vi.advanceTimersByTime(2000);

    expect(pupils().style.transform).toBe('');
  });
});
