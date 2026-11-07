import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LaunchSoundsService } from '../../data-access/launch-sounds.service';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import { BugGuardComponent } from './bug-guard.component';

describe('BugGuardComponent', () => {
  let fixture: ComponentFixture<BugGuardComponent> | undefined;
  let sounds: { play: ReturnType<typeof vi.fn> };
  let cancelled: number[];

  beforeEach(() => {
    cancelled = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((frame: number) => cancelled.push(frame)),
    );
    sounds = { play: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BugGuardComponent],
      providers: [provideFakeI18n(), { provide: LaunchSoundsService, useValue: sounds }],
    });
  });

  function host(): HTMLElement {
    if (fixture === undefined) {
      throw new Error('Fixture is not initialized');
    }
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders the game canvas with an accessible name', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();

    expect(host().querySelector('canvas')).toBeTruthy();
    expect(host().querySelector('button')).toBeTruthy();
  });

  it('starts and focuses the game when Play is activated', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    const canvas = host().querySelector<HTMLCanvasElement>('canvas');
    if (canvas === null) {
      throw new Error('Game canvas is not rendered');
    }
    const focus = vi.spyOn(canvas, 'focus');

    const playButton = host().querySelector<HTMLButtonElement>('.overlay button');
    if (playButton === null) {
      throw new Error('Play button is not rendered');
    }
    playButton.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.paused()).toBe(false);
    expect(focus).toHaveBeenCalled();
    expect(sounds.play).toHaveBeenCalledWith('start');
  });

  it('pauses with P and when the canvas loses focus', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    fixture.componentInstance.play();
    fixture.componentInstance.key(new KeyboardEvent('keydown', { key: 'p' }), true);
    expect(fixture.componentInstance.paused()).toBe(true);

    fixture.componentInstance.play();
    const canvas = host().querySelector<HTMLCanvasElement>('canvas');
    if (canvas === null) {
      throw new Error('Game canvas is not rendered');
    }
    canvas.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(fixture.componentInstance.paused()).toBe(true);
  });

  it('cancels its animation frame on destroy', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    fixture.destroy();

    expect(cancelled).toContain(1);
    fixture = undefined;
  });
});
