import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChatMuteToggleComponent } from './chat-mute-toggle.component';

describe('ChatMuteToggleComponent', () => {
  let fixture: ComponentFixture<ChatMuteToggleComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatMuteToggleComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatMuteToggleComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('muted', false);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  function control(): HTMLInputElement {
    const input = element.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(input).not.toBeNull();
    return input!;
  }

  function status(): HTMLElement | null {
    return element.querySelector<HTMLElement>('[role="status"]');
  }

  it('is a native switch the keyboard reaches and operates on its own', () => {
    const input = control();

    expect(input.type).toBe('checkbox');
    expect(input.disabled).toBe(false);
    expect(input.tabIndex).not.toBe(-1);
  });

  it('names the control with the translated label', () => {
    expect(element.textContent).toContain('Silenciar chat');
  });

  it('reports the state to assistive technology through the switch', () => {
    expect(control().checked).toBe(false);

    fixture.componentRef.setInput('muted', true);
    fixture.detectChanges();

    expect(control().checked).toBe(true);
  });

  it('announces the state in a polite live region', () => {
    expect(status()?.textContent?.trim()).toBe('Chat con avisos');

    fixture.componentRef.setInput('muted', true);
    fixture.detectChanges();

    expect(status()?.textContent?.trim()).toBe('Chat silenciado');
  });

  it('asks for the opposite state when it is toggled', () => {
    const emitted = vi.fn();
    fixture.componentInstance.mutedChange.subscribe(emitted);

    control().click();
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledWith(true);
  });

  it('asks for the alerts back when it is toggled off', () => {
    fixture.componentRef.setInput('muted', true);
    fixture.detectChanges();
    const emitted = vi.fn();
    fixture.componentInstance.mutedChange.subscribe(emitted);

    control().click();
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledWith(false);
  });

  it('asks once per toggle and leaves the announced state to the container', () => {
    const emitted = vi.fn();
    fixture.componentInstance.mutedChange.subscribe(emitted);

    control().click();
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledTimes(1);
    expect(emitted).toHaveBeenCalledWith(true);
    // The container has not answered, so nothing is announced as silenced yet.
    expect(status()?.textContent?.trim()).toBe('Chat con avisos');
  });

  it('blocks a second change while the first one is in flight', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    expect(control().disabled).toBe(true);
  });
});
