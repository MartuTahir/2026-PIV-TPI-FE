import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { StreakComponent } from './streak.component';

/**
 * HU-73, T-73.3: the student's streak HUD. The current streak rides on the institutional
 * `generic-streak-flame` (real value, no fixed number) and the best streak reads as text.
 */
describe('StreakComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n()] }));

  function render(current: number, max: number): ComponentFixture<StreakComponent> {
    const fixture = TestBed.createComponent(StreakComponent);
    fixture.componentRef.setInput('current', current);
    fixture.componentRef.setInput('max', max);
    fixture.detectChanges();
    return fixture;
  }

  function flameOf(fixture: ComponentFixture<StreakComponent>): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector('generic-streak-flame');
  }

  it('shows the institutional flame with the real current streak', () => {
    const fixture = render(4, 9);

    const flame = flameOf(fixture);
    expect(flame).not.toBeNull();
    // The kit renders the number and its unit as text, not only as an icon (CA4, accessibility).
    expect(flame?.textContent).toContain('4');
    expect(flame?.textContent).toContain('días');
  });

  it('lights the flame while the streak is alive and dims it at zero', () => {
    expect(flameOf(render(4, 9))?.classList.contains('inactive')).toBe(false);
    expect(flameOf(render(0, 9))?.classList.contains('inactive')).toBe(true);
  });

  it('shows the best streak only when there is one', () => {
    const withBest = render(4, 9);
    expect((withBest.nativeElement as HTMLElement).querySelector('.streak-max')?.textContent).toBe(
      '9',
    );

    const withoutBest = render(4, 0);
    expect((withoutBest.nativeElement as HTMLElement).querySelector('.streak-max')).toBeNull();
  });

  it('names the HUD with the current and the best streak for screen readers', () => {
    const wrapper = (render(4, 9).nativeElement as HTMLElement).querySelector('.streak');

    expect(wrapper?.getAttribute('aria-label')).toBe('4 días de racha. Racha máxima: 9 días');
  });

  it('gives the flame a localised accessible name that also carries the best streak', () => {
    // The kit's own default label is Spanish-only and misses the best streak, so the component
    // feeds it one translated and complete.
    const flame = flameOf(render(3, 7));

    expect(flame?.getAttribute('aria-label')).toBe('3 días de racha. Racha máxima: 7 días');
  });

  it('announces a neutral lost-streak label instead of the kit default when the streak is gone', () => {
    const flame = flameOf(render(0, 5));

    expect(flame?.getAttribute('aria-label')).toBe('Sin racha');
  });

  it('updates the flame and the best streak when the inputs change', () => {
    const fixture = render(1, 1);

    fixture.componentRef.setInput('current', 6);
    fixture.componentRef.setInput('max', 12);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(flameOf(fixture)?.textContent).toContain('6');
    expect(host.querySelector('.streak-max')?.textContent).toBe('12');
    expect(host.querySelector('.streak')?.getAttribute('aria-label')).toBe(
      '6 días de racha. Racha máxima: 12 días',
    );
  });
});
