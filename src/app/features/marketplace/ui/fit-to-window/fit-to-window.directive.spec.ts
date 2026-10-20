import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FitToWindowDirective } from './fit-to-window.directive';

@Component({
  imports: [FitToWindowDirective],
  template: `
    <div data-market-viewport>
      <section class="page" [appFitToWindow]="content()" [fitFill]="fill()"></section>
    </div>
  `,
})
class HostComponent {
  readonly content = signal('a');
  readonly fill = signal(false);
}

/** Top of the page and bottom of its area, in window pixels. */
const PAGE_TOP = 100;
const AREA_BOTTOM = 600;

describe('FitToWindowDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  /** Height of the page content at full size; it shrinks with the zoom, as in a browser. */
  let contentHeight = 0;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): HTMLElement => root().querySelector<HTMLElement>('.page')!;
  const zoom = (): number => Number(page().style.zoom || 1);

  /** jsdom lays nothing out: the page and its area report what a browser would. */
  const fakeLayout = (): void => {
    const area = root().querySelector<HTMLElement>('[data-market-viewport]')!;
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, AREA_BOTTOM));
    vi.spyOn(page(), 'getBoundingClientRect').mockImplementation(() => {
      const minHeight = parseFloat(page().style.minHeight) || 0;
      const height = Math.max(contentHeight, minHeight) * zoom();
      return new DOMRect(0, PAGE_TOP, 1000, height);
    });
  };

  const render = async (desktop: boolean): Promise<void> => {
    vi.stubGlobal(
      'matchMedia',
      desktop
        ? (query: string): { matches: boolean; media: string } => ({ matches: true, media: query })
        : undefined,
    );
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    fakeLayout();
    // A new content value runs the fit again, now with the layout above.
    fixture.componentInstance.content.set('b');
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the full size where the market scrolls (no desktop viewport)', async () => {
    contentHeight = 2000;
    await render(false);
    expect(zoom()).toBe(1);
    expect(page().style.minHeight).toBe('');
  });

  it('keeps the full size when the page already fits', async () => {
    contentHeight = 400;
    await render(true);
    expect(zoom()).toBe(1);
  });

  it('shrinks the page to fit when it stays above the accessible minimum', async () => {
    contentHeight = 800;
    await render(true);
    // The raw fit would be 0.625, but 0.8 keeps 32px controls at or above 24px.
    expect(zoom()).toBe(0.8);
    expect(PAGE_TOP + contentHeight * zoom()).toBeGreaterThan(AREA_BOTTOM);
  });

  it('never shrinks below the 24px target-size minimum', async () => {
    contentHeight = 5000;
    await render(true);
    expect(zoom()).toBe(0.8);
  });

  it('takes a short page to the foot of its area with fitFill', async () => {
    contentHeight = 300;
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.fill.set(true);
    vi.stubGlobal('matchMedia', (query: string): { matches: boolean; media: string } => ({
      matches: true,
      media: query,
    }));
    fixture.detectChanges();
    fakeLayout();
    fixture.componentInstance.content.set('b');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(zoom()).toBe(1);
    expect(page().style.minHeight).toBe(`${AREA_BOTTOM - PAGE_TOP}px`);
  });
});
