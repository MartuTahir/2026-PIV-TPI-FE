import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WalletFlightService } from './wallet-flight.service';

describe('WalletFlightService', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function setUp(
    width: number,
    reduceMotion = false,
  ): {
    animate: ReturnType<typeof vi.fn>;
    flight: Animation;
  } {
    vi.stubGlobal('matchMedia', () => ({ matches: reduceMotion }));
    const flight = {} as Animation;
    const animate = vi.fn(() => flight);
    Element.prototype.animate = animate;
    document.body.innerHTML = '<nav class="cohort-nav"><a href="/courses/c-1/inventory"></a></nav>';
    const wallet = document.querySelector('a') as HTMLElement;
    vi.spyOn(wallet, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width,
      height: width,
    } as DOMRect);
    return { animate, flight };
  }

  const token = (): Element | null => document.querySelector('.wallet-flight');
  const fly = (): void => TestBed.inject(WalletFlightService).fly({ kind: 'shield', tier: 2 });

  it('flies the icon of the item, removes it on landing and pulses the wallet', () => {
    const { animate, flight } = setUp(40);

    fly();
    expect(token()?.tagName.toLowerCase()).toBe('generic-item-icon');
    expect(token()?.querySelector('svg')).not.toBeNull();
    expect(token()?.getAttribute('aria-hidden')).toBe('true');
    expect(animate).toHaveBeenCalledTimes(1);

    flight.onfinish?.call(flight, {} as AnimationPlaybackEvent);
    expect(token()).toBeNull();
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the wallet link is hidden', () => {
    const { animate } = setUp(0);

    fly();

    expect(token()).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });

  it('does nothing under reduced motion', () => {
    const { animate } = setUp(40, true);

    fly();

    expect(token()).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });
});
