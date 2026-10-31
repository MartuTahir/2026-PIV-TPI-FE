import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ArcadeWalkwayComponent } from './arcade-walkway.component';
import { ArcadePirateFinaleComponent } from './arcade-pirate-finale.component';

describe('Pirate treasure finale', () => {
  let fixture: ComponentFixture<ArcadeWalkwayComponent>;
  let walkway: ArcadeWalkwayComponent;
  const matchMedia = window.matchMedia;

  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    window.matchMedia = (query: string): MediaQueryList =>
      ({ matches: false, media: query }) as MediaQueryList;
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(ArcadeWalkwayComponent);
    fixture.componentRef.setInput('questions', []);
    fixture.componentRef.setInput('world', 'PIRATE_ISLAND');
    fixture.componentRef.setInput('pet', { kind: 'DRONE' });
    fixture.detectChanges();
    walkway = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    window.matchMedia = matchMedia;
    vi.unstubAllGlobals();
  });

  it('starts only after a registered delivery and skips to review without resubmitting', () => {
    const exit = vi.fn();
    walkway.exit.subscribe(exit);
    walkway.confirmExit();
    walkway.confirmExit();
    fixture.componentRef.setInput('delivery', 'sending');
    fixture.detectChanges();
    expect(exit).toHaveBeenCalledOnce();
    expect(walkway.rescueActive()).toBe(false);
    fixture.componentRef.setInput('submitted', true);
    fixture.componentRef.setInput('outcomes', {});
    fixture.detectChanges();
    fixture.detectChanges();
    expect(walkway.rescueActive()).toBe(true);
    const finale = fixture.debugElement.query(By.directive(ArcadePirateFinaleComponent))
      .componentInstance as ArcadePirateFinaleComponent;
    expect(finale.sprite()).toEqual(walkway.spriteStyle(walkway.player().idle));
    finale.elapsed.set(1800);
    expect(finale.boarding()).toBeGreaterThan(0);
    finale.elapsed.set(3000);
    expect(finale.boarding()).toBe(1);
    walkway.finishSpecialFinale();
    fixture.detectChanges();
    expect(walkway.rescueActive()).toBe(false);
    expect(walkway.tourX() !== null || walkway.tourDone()).toBe(true);
    expect(exit).toHaveBeenCalledOnce();
  });

  it('does not start if delivery fails', () => {
    walkway.confirmExit();
    fixture.componentRef.setInput('delivery', 'sending');
    fixture.detectChanges();
    fixture.componentRef.setInput('delivery', 'idle');
    fixture.detectChanges();
    expect(walkway.rescueActive()).toBe(false);
    expect(walkway.closing()).toBe(false);
  });
});
