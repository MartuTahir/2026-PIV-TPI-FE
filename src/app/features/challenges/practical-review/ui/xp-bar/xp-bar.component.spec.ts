import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { XpBarComponent, XpBarSegment } from './xp-bar.component';

function render(inputs: {
  segments: readonly XpBarSegment[];
  fillPercent?: number | null;
  ariaLabel?: string;
  interactive?: boolean;
  animationActive?: boolean;
  animationKey?: string | null;
}): ComponentFixture<XpBarComponent> {
  TestBed.configureTestingModule({
    imports: [XpBarComponent],
    providers: [provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(XpBarComponent);
  fixture.componentRef.setInput('segments', inputs.segments);
  if (inputs.fillPercent !== undefined) {
    fixture.componentRef.setInput('fillPercent', inputs.fillPercent);
  }
  if (inputs.ariaLabel !== undefined) {
    fixture.componentRef.setInput('ariaLabel', inputs.ariaLabel);
  }
  if (inputs.interactive !== undefined) {
    fixture.componentRef.setInput('interactive', inputs.interactive);
  }
  if (inputs.animationActive !== undefined) {
    fixture.componentRef.setInput('animationActive', inputs.animationActive);
  }
  if (inputs.animationKey !== undefined) {
    fixture.componentRef.setInput('animationKey', inputs.animationKey);
  }
  fixture.detectChanges();
  return fixture;
}

describe('XpBarComponent', () => {
  const sampleSegments: readonly XpBarSegment[] = [
    {
      id: 'c1',
      name: 'Correctitud',
      xp: 120,
      xpText: '120',
      color: 'var(--accent-primary)',
      striped: false,
    },
    {
      id: 'b1',
      name: 'Boost',
      xp: 70,
      xpText: '70',
      color: 'var(--accent-gold)',
      striped: true,
    },
  ];

  it('fills the track proportionally when fillPercent is provided', () => {
    const fixture = render({
      segments: sampleSegments,
      fillPercent: 76,
      ariaLabel: 'Recompensa: Total: 190 de 250 XP',
    });
    const host = fixture.nativeElement as HTMLElement;
    const fill = host.querySelector<HTMLElement>('.bar-fill');
    const bar = host.querySelector<HTMLElement>('.bar');

    expect(fill?.style.width).toBe('76%');
    expect(bar?.getAttribute('aria-label')).toBe('Recompensa: Total: 190 de 250 XP');
  });

  it('defaults to 100% fill when fillPercent is null', () => {
    const fixture = render({ segments: sampleSegments, fillPercent: null });
    const fill = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.bar-fill');

    expect(fill?.style.width).toBe('100%');
  });

  it('leaves the track empty when fillPercent is 0', () => {
    const fixture = render({ segments: sampleSegments, fillPercent: 0 });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.bar')).not.toBeNull();
    expect(host.querySelector('.bar-fill')).toBeNull();
  });

  it('renders 15+ criteria and 6+ boosts proportionally inside the filled track', () => {
    const manySegments: XpBarSegment[] = [
      ...Array.from({ length: 15 }, (_, index) => ({
        id: `c-${index}`,
        name: `Criterio ${index + 1}`,
        xp: 10 + index,
        xpText: `${10 + index}`,
        color: 'var(--accent-primary)',
        striped: false,
      })),
      ...Array.from({ length: 6 }, (_, index) => ({
        id: `b-${index}`,
        name: `Boost ${index + 1}`,
        xp: 5 + index,
        xpText: `${5 + index}`,
        color: 'var(--accent-gold)',
        striped: true,
      })),
    ];

    const fixture = render({ segments: manySegments, fillPercent: 76 });
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.segment',
    );

    expect(buttons).toHaveLength(21);
    expect(buttons[0].style.flexGrow).toBe('10');
    expect(buttons[20].style.flexGrow).toBe('10');
  });

  it('shows a static availability note instead of an inert button when interactive is false', () => {
    const fixture = render({ segments: sampleSegments, interactive: false });
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('.segment')?.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();

    expect(host.querySelector('.bar-active-trigger')).toBeNull();
    expect(host.querySelector('.bar-active-static')?.textContent).toContain(
      'Sin detalle disponible',
    );
  });

  it('emits segmentActivated once when clicking a segment directly, and ignores clicks when non-interactive', () => {
    const fixture = render({ segments: sampleSegments });
    const emitted: { id: string; kind: string }[] = [];
    fixture.componentInstance.segmentActivated.subscribe(target => emitted.push(target));

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '.segment',
    );
    buttons[0].click();
    buttons[1].click();

    expect(emitted).toEqual([
      { id: 'c1', kind: 'criterion' },
      { id: 'b1', kind: 'boost' },
    ]);

    fixture.componentRef.setInput('interactive', false);
    fixture.detectChanges();
    buttons[0].click();

    expect(emitted).toHaveLength(2);
  });

  describe('sequential highlight animation', () => {
    const originalMatchMedia = window.matchMedia;

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    });

    it('highlights each segment and shows its active label sequentially, then clears', () => {
      vi.useFakeTimers();
      const fixture = render({
        segments: sampleSegments,
        animationActive: true,
        animationKey: 'attempt-1',
      });
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain(
        'Correctitud',
      );
      expect(host.querySelectorAll('.segment')[0].classList.contains('is-active')).toBe(true);

      vi.advanceTimersByTime(900);
      fixture.detectChanges();

      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Boost');
      expect(host.querySelectorAll('.segment')[1].classList.contains('is-active')).toBe(true);

      vi.advanceTimersByTime(900);
      fixture.detectChanges();

      expect(host.querySelector('[data-testid="bar-active"]')).toBeNull();
      expect(host.querySelector('.segment.is-active')).toBeNull();
    });

    it('gives temporary priority to manual hover without cancelling the sequence, then resumes on mouseleave', () => {
      vi.useFakeTimers();
      const threeSegments: readonly XpBarSegment[] = [
        ...sampleSegments,
        {
          id: 'b2',
          name: 'Racha',
          xp: 30,
          xpText: '30',
          color: 'var(--accent-gold)',
          striped: true,
        },
      ];
      const fixture = render({
        segments: threeSegments,
        animationActive: true,
        animationKey: 'attempt-1',
      });
      const host = fixture.nativeElement as HTMLElement;
      const buttons = host.querySelectorAll<HTMLButtonElement>('.segment');

      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain(
        'Correctitud',
      );

      // Hovering segment 3 overrides the active label immediately.
      buttons[2].dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Racha');

      // Advancing time while hovering keeps segment 3 active without fighting manual hover.
      vi.advanceTimersByTime(900);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Racha');

      // Leaving hover reveals the current timeline segment (segment 2 at t=900ms) and finishes.
      host.querySelector('.bar-interaction')?.dispatchEvent(new MouseEvent('mouseleave'));
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Boost');

      vi.advanceTimersByTime(900);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Racha');

      vi.advanceTimersByTime(900);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')).toBeNull();

      // Leaving and re-entering the tab replays the sequence.
      fixture.componentRef.setInput('animationActive', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('animationActive', true);
      fixture.detectChanges();

      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain(
        'Correctitud',
      );
    });

    it('gives temporary priority to manual focus without cancelling the sequence, then resumes on blur', () => {
      vi.useFakeTimers();
      const threeSegments: readonly XpBarSegment[] = [
        ...sampleSegments,
        {
          id: 'b2',
          name: 'Racha',
          xp: 30,
          xpText: '30',
          color: 'var(--accent-gold)',
          striped: true,
        },
      ];
      const fixture = render({
        segments: threeSegments,
        animationActive: true,
        animationKey: 'attempt-1',
      });
      const host = fixture.nativeElement as HTMLElement;
      const buttons = host.querySelectorAll<HTMLButtonElement>('.segment');

      buttons[2].dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Racha');

      vi.advanceTimersByTime(900);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Racha');

      buttons[2].dispatchEvent(new FocusEvent('blur'));
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Boost');

      vi.advanceTimersByTime(1800);
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="bar-active"]')).toBeNull();
    });

    it('skips timed sequence when prefers-reduced-motion is enabled', () => {
      vi.useFakeTimers();
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn((query: string) => ({
          matches: query.includes('prefers-reduced-motion'),
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });

      const fixture = render({
        segments: sampleSegments,
        animationActive: true,
        animationKey: 'attempt-1',
      });
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-testid="bar-active"]')).toBeNull();
      expect(host.querySelectorAll('.segment')).toHaveLength(2);
    });
  });

  it('does not inflate fillPercent with minimum segment widths or gaps when many segments are rendered', () => {
    const manySegments: XpBarSegment[] = Array.from({ length: 21 }, (_, index) => ({
      id: `seg-${index}`,
      name: `Criterio ${index + 1}`,
      xp: 1,
      xpText: '1',
      color: 'var(--accent-primary)',
      striped: index >= 15,
    }));

    const fixture = render({ segments: manySegments, fillPercent: 20 });
    const host = fixture.nativeElement as HTMLElement;
    const fill = host.querySelector<HTMLElement>('.bar-fill')!;
    const segment = host.querySelector<HTMLElement>('.segment')!;
    const fillStyle = getComputedStyle(fill);
    const segmentStyle = getComputedStyle(segment);

    expect(fill.style.width).toBe('20%');
    expect(fillStyle.minWidth).not.toBe('min-content');
    expect(fillStyle.gap === '0px' || fillStyle.gap === 'normal' || fillStyle.gap === '').toBe(
      true,
    );
    expect(segmentStyle.minWidth).toBe('0px');
    expect(host.querySelectorAll('.legend .chip')).toHaveLength(21);

    segment.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="bar-active"]')?.textContent).toContain('Criterio 1');
  });
});
