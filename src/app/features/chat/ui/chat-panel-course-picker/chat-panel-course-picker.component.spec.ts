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
import { PanelCourse } from '../../data-access/chat-panel.logic';
import { ChatPanelCoursePickerComponent } from './chat-panel-course-picker.component';

const COURSES: readonly PanelCourse[] = [
  { id: 'c-1', name: 'Algoritmos II', unread: 0 },
  { id: 'c-2', name: 'Análisis I', unread: 3 },
];

describe('ChatPanelCoursePickerComponent', () => {
  let fixture: ComponentFixture<ChatPanelCoursePickerComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatPanelCoursePickerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPanelCoursePickerComponent);
    element = fixture.nativeElement as HTMLElement;
    // jsdom only focuses elements connected to the document, so the host must be attached.
    document.body.appendChild(element);
    fixture.componentRef.setInput('courses', COURSES);
    fixture.componentRef.setInput('selectedId', 'c-1');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    element?.remove();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  function trigger(): HTMLButtonElement {
    return element.querySelector<HTMLButtonElement>('generic-select [role="combobox"]')!;
  }

  function options(): readonly HTMLElement[] {
    return Array.from(element.querySelectorAll<HTMLElement>('generic-select [role="option"]'));
  }

  function open(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('uses the kit listbox select, labelled "Curso", showing the selected course', () => {
    expect(element.querySelector('generic-select label')?.textContent?.trim()).toBe('Curso');
    expect(trigger().textContent).toContain('Algoritmos II');
    expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
  });

  it('lists every course and marks only the selected one', () => {
    open();

    expect(options().map(option => option.textContent?.trim().split(/\s+/)[0])).toEqual([
      'Algoritmos',
      'Análisis',
    ]);
    expect(options().map(option => option.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
    ]);
  });

  it('shows the unread count of a course as a badge that is also read aloud', () => {
    open();

    const [first, second] = options();
    expect(first.querySelector('generic-badge')).toBeNull();
    expect(second.querySelector('generic-badge')?.textContent?.trim()).toBe('3');
    expect(second.getAttribute('aria-label')).toBe('Análisis I, 3 sin leer');
  });

  it('emits the picked course and nothing when the selected one is picked again', () => {
    const picked: string[] = [];
    fixture.componentInstance.courseSelect.subscribe(id => picked.push(id));

    open();
    options()[1].click();
    fixture.detectChanges();
    open();
    options()[0].click();
    fixture.detectChanges();

    expect(picked).toEqual(['c-2']);
  });

  it('shows the "+N in others" badge only when there is unread elsewhere', () => {
    expect(element.querySelector('.picker-other')).toBeNull();

    fixture.componentRef.setInput('otherUnread', 4);
    fixture.detectChanges();

    expect(element.querySelector('.picker-other')?.textContent).toContain('+4 en otros');
  });
});
