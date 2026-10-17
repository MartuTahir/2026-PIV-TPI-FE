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
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { CourseChannelMessage } from '../channel-message-item/channel-message-item.component';
import { CourseChannelViewComponent } from './course-channel-view.component';

describe('CourseChannelViewComponent', () => {
  let fixture: ComponentFixture<CourseChannelViewComponent>;

  const message: CourseChannelMessage = {
    id: '1',
    text: 'Hola',
    from: 'them',
    authorRole: 'STUDENT',
    status: 'DELIVERED',
  };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [CourseChannelViewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseChannelViewComponent);
    fixture.componentRef.setInput('channelName', 'Canal del curso');
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('messages', [message]);
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('keeps the full-page layout unless the host asks for the compact one', () => {
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).classList.contains('conversation-compact')).toBe(
      false,
    );
  });

  it('adopts the compact layout when the host provides it, so it fits the chat panel', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [CourseChannelViewComponent],
      providers: [provideSpanishI18n(), { provide: CHAT_COMPACT_LAYOUT, useValue: true }],
    }).compileComponents();
    const compact = TestBed.createComponent(CourseChannelViewComponent);
    compact.componentRef.setInput('channelName', 'Canal del curso');
    compact.componentRef.setInput('status', 'ACTIVE');
    compact.componentRef.setInput('messages', [message]);
    compact.detectChanges();

    expect((compact.nativeElement as HTMLElement).classList.contains('conversation-compact')).toBe(
      true,
    );
  });

  it('scrolls the feed to the newest message whenever the messages change', async () => {
    fixture.detectChanges();
    const feed = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="log"]')!;
    const writes: number[] = [];
    Object.defineProperty(feed, 'scrollHeight', { value: 480, configurable: true });
    Object.defineProperty(feed, 'scrollTop', {
      get: () => 0,
      set: (value: number) => writes.push(value),
      configurable: true,
    });

    fixture.componentRef.setInput('messages', [message, { ...message, id: '2', text: 'Otro' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(writes).toContain(480);
  });

  it('exposes the feed as a polite live log region', () => {
    fixture.detectChanges();
    const feed = (fixture.nativeElement as HTMLElement).querySelector('[role="log"]');

    expect(feed).not.toBeNull();
    expect(feed?.getAttribute('aria-live')).toBe('polite');
    expect(feed?.getAttribute('aria-relevant')).toBe('additions');
  });

  it('moves focus to the composer once the channel is ready', () => {
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.channel__composer input',
    );
    expect(document.activeElement).toBe(input);

    document.body.removeChild(fixture.nativeElement);
  });

  it('does not move focus to the composer while the channel is read-only', () => {
    fixture.componentRef.setInput('status', 'READ_ONLY');
    fixture.componentRef.setInput('readOnly', true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.channel__composer input',
    );
    expect(document.activeElement).not.toBe(input);

    document.body.removeChild(fixture.nativeElement);
  });

  it('disables the input and the send control while the channel is read-only', () => {
    fixture.componentRef.setInput('status', 'READ_ONLY');
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('.channel__composer input');
    const sendButton = element.querySelector<HTMLButtonElement>('button[type="submit"]');

    expect(input?.disabled).toBe(true);
    expect(sendButton?.disabled).toBe(true);
    expect(element.textContent).toContain('Solo lectura');
  });

  it('shows the mute control with the state of the room', () => {
    fixture.componentRef.setInput('muted', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const toggle = element.querySelector<HTMLButtonElement>(
      'app-chat-mute-toggle button.chat-mute',
    );

    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('app-chat-mute-toggle [role="status"]')?.textContent).toContain(
      'Chat silenciado',
    );
  });

  it('asks the container for the state the person chose', () => {
    fixture.componentRef.setInput('muted', false);
    fixture.detectChanges();
    const emitted = vi.fn();
    fixture.componentInstance.mutedChange.subscribe(emitted);

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-chat-mute-toggle button.chat-mute')
      ?.click();
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledWith(true);
  });

  it('renders the send error when the broker rejects a message', () => {
    fixture.componentRef.setInput('sendError', 'No se pudo enviar el mensaje.');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudo enviar el mensaje.',
    );
  });

  it('emits the trimmed draft on submit and clears it', () => {
    fixture.detectChanges();
    const emitted = vi.fn();
    fixture.componentInstance.send.subscribe(emitted);
    fixture.componentInstance.draft.set('  hola  ');

    fixture.componentInstance.submit();

    expect(emitted).toHaveBeenCalledWith('hola');
    expect(fixture.componentInstance.draft()).toBe('');
  });

  it('does not emit while read-only', () => {
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    const emitted = vi.fn();
    fixture.componentInstance.send.subscribe(emitted);
    fixture.componentInstance.draft.set('hola');

    fixture.componentInstance.submit();

    expect(emitted).not.toHaveBeenCalled();
  });
});
