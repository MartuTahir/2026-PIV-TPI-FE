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

    const role = element.querySelector('.message__role');
    expect(role?.textContent?.trim()).toBe('Docente');
    expect(role?.getAttribute('aria-label')).toBe('Mensaje enviado por el docente');
  });

  it('labels a student message', () => {
    const element = render({
      id: '2',
      text: 'Gracias',
      from: 'them',
      authorRole: 'STUDENT',
      status: 'DELIVERED',
    });

    const role = element.querySelector('.message__role');
    expect(role?.textContent?.trim()).toBe('Alumno');
    expect(role?.getAttribute('aria-label')).toBe('Mensaje enviado por un alumno');
  });

  it('omits the role chip when the role cannot be resolved', () => {
    const element = render({
      id: '3',
      text: 'Hola',
      from: 'them',
      authorRole: null,
      status: 'DELIVERED',
    });

    expect(element.querySelector('.message__role')).toBeNull();
  });
});
