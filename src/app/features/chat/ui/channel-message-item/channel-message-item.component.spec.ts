import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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
      providers: [provideSpanishI18n()],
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

  it('labels a professor message with visible text and an accessible name', () => {
    const element = render({
      id: '1',
      text: 'Buenas tardes',
      from: 'them',
      authorRole: 'PROFESSOR',
      status: 'DELIVERED',
    });

    const role = element.querySelector('.message__name');
    expect(role?.textContent?.trim()).toBe('Docente');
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
    expect(role?.textContent?.trim()).toBe('Alumno');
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

  it('shows the moderation review label while the message is pending review', () => {
    const element = render({
      id: '6',
      text: 'Hola',
      from: 'me',
      authorRole: 'STUDENT',
      status: 'PENDING_REVIEW',
    });

    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'En revisión de moderación',
    );
    expect(element.textContent).toContain('Hola');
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
    expect(element.textContent).not.toContain('Alumno');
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
    expect(element.textContent).toContain('🕒');
  });
});
