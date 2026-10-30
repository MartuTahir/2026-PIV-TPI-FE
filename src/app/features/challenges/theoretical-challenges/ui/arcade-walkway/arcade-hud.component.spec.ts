import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ArcadeHudComponent } from './arcade-hud.component';

describe('ArcadeHudComponent', () => {
  let fixture: ComponentFixture<ArcadeHudComponent>;

  beforeEach((): void => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ArcadeHudComponent);
    fixture.componentRef.setInput('speedLabel', '×1');
    fixture.componentRef.setInput('speedAriaLabel', 'Velocidad ×1');
    fixture.componentRef.setInput('answeredCount', 1);
    fixture.componentRef.setInput('questionCount', 3);
    fixture.componentRef.setInput('nextLabel', 'Siguiente');
  });

  it('keeps the HUD actions and touch releases independently wired', () => {
    const cycleSpeed = vi.fn<() => void>();
    const move = vi.fn<(direction: number) => void>();
    const releaseMove = vi.fn<() => void>();
    const climb = vi.fn<(direction: -1 | 0 | 1) => void>();
    const releaseClimb = vi.fn<() => void>();
    fixture.componentInstance.cycleSpeed.subscribe(cycleSpeed);
    fixture.componentInstance.move.subscribe(move);
    fixture.componentInstance.releaseMove.subscribe(releaseMove);
    fixture.componentInstance.climb.subscribe(climb);
    fixture.componentInstance.releaseClimb.subscribe(releaseClimb);
    fixture.componentRef.setInput('touchControls', true);
    fixture.componentRef.setInput('hasTerrain', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.speed-toggle')!.click();
    const left = host.querySelectorAll<HTMLButtonElement>('.touch-controls button')[0];
    left.dispatchEvent(new Event('pointerdown'));
    left.dispatchEvent(new Event('pointerup'));
    const up = host.querySelectorAll<HTMLButtonElement>('.touch-controls button')[3];
    up.dispatchEvent(new Event('pointerdown'));
    up.dispatchEvent(new Event('pointerup'));

    expect(cycleSpeed).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalledWith(-1);
    expect(releaseMove).toHaveBeenCalledTimes(1);
    expect(climb).toHaveBeenCalledWith(1);
    expect(releaseClimb).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.hud-count')?.textContent).toContain('1/3');
  });

  it('does not offer the next-question action after submission', () => {
    fixture.componentRef.setInput('submitted', true);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hud > .pixel-button')).toBeNull();
  });

  it('hides the next-character action while a machine or a dialog is open', () => {
    const next = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.hud > .pixel-button');
    fixture.detectChanges();
    expect(next()).not.toBeNull();

    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(next()).toBeNull();
  });
});
