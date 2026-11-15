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

  it('pauses when the pause button receives focus before the click', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    fixture.componentInstance.play();
    fixture.detectChanges();
    const canvas = host().querySelector<HTMLCanvasElement>('canvas');
    const button = host().querySelector<HTMLButtonElement>('footer button');
    if (canvas === null || button === null) throw new Error('Game controls are not rendered');

    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    canvas.dispatchEvent(new FocusEvent('blur', { relatedTarget: button }));
    button.click();

    expect(fixture.componentInstance.paused()).toBe(true);
    expect(sounds.play).toHaveBeenLastCalledWith('tab');
  });

  it('keeps the canvas focused when the pause button is pressed with the mouse', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    const button = host().querySelector<HTMLButtonElement>('footer button');
    if (button === null) throw new Error('Pause button is not rendered');

    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('plays game-over only when the last file is lost', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    const game = fixture.componentInstance as unknown as {
      files: boolean[];
      bugs: { x: number; y: number; target: number; speed: number }[];
      spawn: number;
      update: (dt: number, height: number) => void;
    };
    game.files = [true, true, false, false];
    game.spawn = 1;
    game.bugs = [{ x: 90, y: 400, target: 0, speed: 0 }];
    game.update(0, 450);
    expect(sounds.play).toHaveBeenLastCalledWith('file-lost');

    game.bugs = [{ x: 230, y: 400, target: 1, speed: 0 }];
    game.update(0, 450);
    expect(sounds.play).toHaveBeenLastCalledWith('game-over');
    expect(fixture.componentInstance.lost()).toBe(true);
  });

  it('cancels its animation frame on destroy', () => {
    fixture = TestBed.createComponent(BugGuardComponent);
    fixture.detectChanges();
    fixture.destroy();

    expect(cancelled).toContain(1);
    fixture = undefined;
  });
});
