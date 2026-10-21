import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';

import {
  PHRASE_INTERVAL_MS,
  SLOW_WAIT_MS,
  REPO_CREATING_PHRASE_KEYS,
  RepoCreatingOverlayComponent,
} from './repo-creating-overlay.component';

describe('RepoCreatingOverlayComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Keep the lazy Hernan block (three.js) out of the unit test.
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [provideFakeI18n()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setup(): {
    fixture: ComponentFixture<RepoCreatingOverlayComponent>;
    text: () => string;
  } {
    const fixture = TestBed.createComponent(RepoCreatingOverlayComponent);
    fixture.detectChanges();
    const text = (): string =>
      (fixture.nativeElement as HTMLElement).querySelector('.phrase')?.textContent?.trim() ?? '';
    return { fixture, text };
  }

  it('is a polite status region', () => {
    const { fixture } = setup();
    const root = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]');

    expect(root?.getAttribute('aria-live')).toBe('polite');
  });

  it('starts on the first phrase and advances every interval', () => {
    const { fixture, text } = setup();
    expect(text()).toBe(REPO_CREATING_PHRASE_KEYS[0]);

    vi.advanceTimersByTime(PHRASE_INTERVAL_MS);
    fixture.detectChanges();
    expect(text()).toBe(REPO_CREATING_PHRASE_KEYS[1]);
  });

  it('wraps around after the last phrase', () => {
    const { fixture, text } = setup();

    vi.advanceTimersByTime(PHRASE_INTERVAL_MS * REPO_CREATING_PHRASE_KEYS.length);
    fixture.detectChanges();

    expect(text()).toBe(REPO_CREATING_PHRASE_KEYS[0]);
  });

  it('shows the message override instead of the phrases', () => {
    const { fixture, text } = setup();
    fixture.componentRef.setInput('message', 'Custom text');
    fixture.detectChanges();

    expect(text()).toBe('Custom text');
  });

  it('clears the interval on destroy', () => {
    const { fixture } = setup();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    fixture.destroy();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the challenge line only when a name is given', () => {
    const { fixture } = setup();
    const line = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.challenge-name');
    expect(line()).toBeNull();

    fixture.componentRef.setInput('challengeName', 'test marti');
    fixture.detectChanges();

    expect(line()?.textContent).toContain('repoCreating.forChallenge');
  });

  it('adds the calmer notice only after the slow-wait threshold', () => {
    const { fixture } = setup();
    const note = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.slow-note');

    vi.advanceTimersByTime(SLOW_WAIT_MS - 1);
    fixture.detectChanges();
    expect(note()).toBeNull();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(note()?.textContent).toContain('repoCreating.slow');
  });
});
