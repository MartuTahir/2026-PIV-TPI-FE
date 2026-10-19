import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { EMPTY, Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import {
  ChannelMessageItemComponent,
  CourseChannelMessage,
} from './channel-message-item.component';

describe('ChannelMessageItemComponent', () => {
  let fixture: ComponentFixture<ChannelMessageItemComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChannelMessageItemComponent],
      providers: [
        provideSpanishI18n(),
        { provide: MiniProfileService, useValue: { get: (): Observable<never> => EMPTY } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChannelMessageItemComponent);
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  function render(message: CourseChannelMessage): HTMLElement {
    fixture.componentRef.setInput('message', message);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('keeps the regular size unless the host asks for the compact layout', () => {
    const element = render({
      id: '1',
      text: 'Hola',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
    });

    expect(element.classList.contains('message-compact')).toBe(false);
  });

  it('uses the compact size inside the chat panel', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChannelMessageItemComponent],
      providers: [provideSpanishI18n(), { provide: CHAT_COMPACT_LAYOUT, useValue: true }],
    }).compileComponents();
    const compact = TestBed.createComponent(ChannelMessageItemComponent);
    compact.componentRef.setInput('message', {
      id: '1',
      text: 'Hola',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
    });
    compact.detectChanges();

    expect((compact.nativeElement as HTMLElement).classList.contains('message-compact')).toBe(true);
  });

  it('labels a professor message with visible text and an accessible name', () => {
    const element = render({
      id: '1',
      text: 'Buenas tardes',
      from: 'them',
      authorRole: 'PROFESSOR',
      status: 'DELIVERED',
    });

    const role = element.querySelector('.message__name');
    expect(role?.textContent?.trim()).toBe('Participante');
    expect(element.querySelector('.message__sr-only')?.textContent?.trim()).toBe('Docente');
    expect(element.querySelector('.message--professor')).not.toBeNull();
  });

  it('labels a student message', () => {
    const element = render({
      id: '2',
      text: 'Gracias',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
    });

    const role = element.querySelector('.message__name');
    expect(role?.textContent?.trim()).toBe('Participante');
    expect(element.querySelector('.message__sr-only')?.textContent?.trim()).toBe('Alumno');
    expect(element.querySelector('.message--role-student')).not.toBeNull();
  });

  it('omits the role chip when the role cannot be resolved', () => {
    const element = render({
      id: '3',
      text: 'Hola',
      from: 'them',
      authorRole: null,
      status: 'DELIVERED',
    });

    expect(element.querySelector('.message__name')?.textContent?.trim()).toBe('Participante');
    expect(element.querySelector('.message__meta .message__sr-only')).toBeNull();
  });

  it('shows the moderation notice instead of the sending label when the message was blocked', () => {
    const element = render({
      id: '4',
      text: 'texto original',
      from: 'me',
      authorRole: 'STUDENT',
      status: 'BLOCKED',
      displayMessage:
        'Tu mensaje no fue enviado porque incumple las normas. Si creés que fue un error, solicitá una apelación.',
    });

    expect(element.textContent).toContain('incumple las normas');
    expect(element.textContent).toContain('apelación');
    expect(element.textContent).not.toContain('texto original');
    expect(element.textContent).not.toContain('Enviando');
  });

  it('shows the person name instead of the generic student label', () => {
    const element = render({
      id: '5',
      text: 'Hola',
      from: 'them',
      authorRole: 'STUDENT',
      authorName: 'Ana Paz',
      status: 'DELIVERED',
    });

    expect(element.querySelector('.message__name')?.textContent?.trim()).toBe('Ana Paz');
    expect(element.querySelector('.message__sr-only')?.textContent?.trim()).toBe('Alumno');
  });

  it('marks each mention as a focusable mark announced as a mention (HU3/16)', () => {
    const element = render({
      id: '6',
      text: 'hola @Bruno Pérez, mirá',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
      mentions: ['Bruno Pérez'],
    });

    const mark = element.querySelector<HTMLElement>('mark.message__mention');
    expect(mark?.getAttribute('tabindex')).toBe('0');
    expect(mark?.querySelector('.message__sr-only')?.textContent?.trim()).toBe(
      'Mención a Bruno Pérez',
    );
    const visible = Array.from(
      element.querySelectorAll('.message__text > span, .message__text [aria-hidden="true"]'),
      node => node.textContent,
    ).join('');
    expect(visible).toBe('hola @Bruno Pérez, mirá');
  });

  it('flags the message a mention notification opened with a text badge, not only colour', () => {
    const element = render({
      id: '7',
      text: 'hola',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
      highlighted: true,
    });

    expect(element.querySelector('.message--highlighted')).not.toBeNull();
    expect(element.textContent).toContain('Mensaje en el que te mencionaron');
  });

  it('renders pending review indicator and opacity class when status is PENDING_REVIEW', () => {
    const element = render({
      id: '6',
      text: 'Mensaje pendiente de moderación',
      from: 'me',
      authorRole: 'STUDENT',
      status: 'PENDING_REVIEW',
    });

    const article = element.querySelector('article');
    expect(article?.classList.contains('message--pending')).toBe(true);
    expect(element.textContent).toContain('Mensaje pendiente de moderación');
    expect(element.textContent).toContain('En revisión de moderación');

    const statusElement = element.querySelector('.message__status');
    expect(statusElement?.getAttribute('role')).toBe('status');
    expect(statusElement?.getAttribute('title')).toContain('revisado');

    const icon = statusElement?.querySelector('[aria-hidden="true"]');
    expect(icon?.textContent?.trim()).toBe('🕒');
  });

  describe('profile card of the author', () => {
    const base: CourseChannelMessage = {
      id: '1',
      text: 'Hola',
      from: 'them',
      authorRole: 'STUDENT',
      authorName: 'Ana Torres',
      status: 'DELIVERED',
    };

    it("opens the card from someone else's name", () => {
      const element = render({ ...base, authorId: 'u-1' });
      expect(element.querySelector('app-user-mini-profile .message__name')?.textContent).toContain(
        'Ana Torres',
      );
    });

    it('leaves the name alone when the message carries no author', () => {
      const element = render(base);
      expect(element.querySelector('app-user-mini-profile')).toBeNull();
      expect(element.querySelector('.message__name')?.textContent).toContain('Ana Torres');
    });

    it("does not offer the viewer's own line", () => {
      const element = render({ ...base, from: 'me', authorId: 'u-1' });
      expect(element.querySelector('app-user-mini-profile')).toBeNull();
    });
  });
});
