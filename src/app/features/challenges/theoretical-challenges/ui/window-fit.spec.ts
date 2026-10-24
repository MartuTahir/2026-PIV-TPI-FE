import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { windowFitHeight } from './window-fit';

/** A page that fills the window below where it starts. */
@Component({
  selector: 'app-fit-host',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FitHostComponent {
  readonly height = windowFitHeight();
}

/** A page that fills the window below the bar stuck at the top. */
@Component({
  selector: 'app-sticky-fit-host',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class StickyFitHostComponent {
  readonly height = windowFitHeight({ belowSticky: true });
}

describe('windowFitHeight', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.querySelectorAll('.layout').forEach(element => element.remove());
  });

  /** Renders the page inside a layout that keeps some padding under it, 200 px from the top. */
  const render = (): { page: FitHostComponent; element: HTMLElement } => {
    const layout = document.createElement('main');
    layout.className = 'layout';
    layout.style.paddingBottom = '32px';
    document.body.append(layout);
    const fixture = TestBed.createComponent(FitHostComponent);
    layout.append(fixture.nativeElement as HTMLElement);
    vi.spyOn(fixture.nativeElement as HTMLElement, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 200, 800, 100),
    );
    fixture.detectChanges();
    TestBed.tick();
    return { page: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
  };

  it('takes what the window leaves below the page, minus the spacing the layout keeps under it', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(900);

    const { page } = render();

    expect(page.height()).toBe(900 - 200 - 32);
  });

  it('measures again when the window is resized', () => {
    const innerHeight = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(900);
    const { page } = render();

    innerHeight.mockReturnValue(700);
    window.dispatchEvent(new Event('resize'));

    expect(page.height()).toBe(700 - 200 - 32);
  });

  it('fits below the stuck tabs, so the header above scrolls away and the page fills the window', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(900);
    const layout = document.createElement('section');
    layout.className = 'layout';
    const tabs = document.createElement('nav');
    tabs.style.position = 'sticky';
    tabs.style.top = '56px';
    const body = document.createElement('main');
    body.style.paddingBottom = '32px';
    layout.append(tabs, body);
    document.body.append(layout);
    const fixture = TestBed.createComponent(StickyFitHostComponent);
    body.append(fixture.nativeElement as HTMLElement);
    // The tabs are 55 px tall, the body starts under them at 300 and the page 20 px lower.
    vi.spyOn(tabs, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 245, 800, 55));
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 300, 800, 500));
    vi.spyOn(fixture.nativeElement as HTMLElement, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 320, 800, 100),
    );
    fixture.detectChanges();
    TestBed.tick();

    expect(fixture.componentInstance.height()).toBe(900 - (56 + 55 + 20) - 32);
  });
});
