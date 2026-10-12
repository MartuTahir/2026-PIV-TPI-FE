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

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input');
    expect(document.activeElement).toBe(input);

    document.body.removeChild(fixture.nativeElement);
  });

  it('does not move focus to the composer while the channel is read-only', () => {
    fixture.componentRef.setInput('status', 'READ_ONLY');
    fixture.componentRef.setInput('readOnly', true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input');
    expect(document.activeElement).not.toBe(input);

    document.body.removeChild(fixture.nativeElement);
  });

  it('disables the input and the send control while the channel is read-only', () => {
    fixture.componentRef.setInput('status', 'READ_ONLY');
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('input');
    const sendButton = element.querySelector<HTMLButtonElement>('button[type="submit"]');

    expect(input?.disabled).toBe(true);
    expect(sendButton?.disabled).toBe(true);
    expect(element.textContent).toContain('Solo lectura');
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
