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
    return element.querySelector<HTMLButtonElement>('.picker-trigger')!;
  }

  function options(): readonly HTMLButtonElement[] {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('.picker-option'));
  }

  function pressKey(key: string): void {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    fixture.detectChanges();
  }

  it('renders the trigger with the label and the selected course name', () => {
    expect(element.querySelector('.picker-trigger')).not.toBeNull();
    expect(trigger().textContent).toContain('Curso');
    expect(trigger().textContent).toContain('Algoritmos II');
  });

  it('keeps the visible text as the accessible name of the trigger', () => {
    expect(trigger().hasAttribute('aria-label')).toBe(false);
    expect(trigger().textContent).toContain('Algoritmos II');
    expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger().hasAttribute('aria-expanded')).toBe(true);
  });

  it('points the chevron down by rotating the kit icon', () => {
    expect(element.querySelector('generic-icon.picker-chevron')).not.toBeNull();
  });

  it('opens the listbox on trigger click and reflects it in aria-expanded', () => {
    expect(element.querySelector('.picker-list')).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    trigger().click();
    fixture.detectChanges();

    expect(element.querySelector('.picker-list')).not.toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('emits the course id and closes when an option is clicked', () => {
    const emitted = vi.fn();
    fixture.componentInstance.courseSelect.subscribe(emitted);

    trigger().click();
    fixture.detectChanges();

    options()[1].click();
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledWith('c-2');
    expect(element.querySelector('.picker-list')).toBeNull();
  });

  it('marks only the selected course as aria-selected', () => {
    trigger().click();
    fixture.detectChanges();

    expect(options()[0].getAttribute('aria-selected')).toBe('true');
    expect(options()[1].getAttribute('aria-selected')).toBe('false');
  });

  it('shows a check mark on the selected course only, so the choice is not only a colour', () => {
    trigger().click();
    fixture.detectChanges();

    expect(options()[0].querySelector('.picker-check')).not.toBeNull();
    expect(options()[1].querySelector('.picker-check')).toBeNull();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    trigger().click();
    fixture.detectChanges();

    pressKey('Escape');

    expect(element.querySelector('.picker-list')).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on an outside click', () => {
    trigger().click();
    fixture.detectChanges();

    const outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    outside.remove();

    expect(element.querySelector('.picker-list')).toBeNull();
  });

  it('shows the "+N in others" badge only when there is unread elsewhere', () => {
    expect(element.textContent).not.toContain('en otros');

    fixture.componentRef.setInput('otherUnread', 4);
    fixture.detectChanges();

    expect(element.textContent).toContain('+4 en otros');
  });

  it('moves the active option with the arrow keys', () => {
    trigger().click();
    fixture.detectChanges();

    expect(options()[0].tabIndex).toBe(0);

    pressKey('ArrowDown');

    expect(options()[1].tabIndex).toBe(0);
    expect(options()[0].tabIndex).toBe(-1);
    expect(document.activeElement).toBe(options()[1]);

    pressKey('ArrowUp');

    expect(options()[0].tabIndex).toBe(0);
    expect(document.activeElement).toBe(options()[0]);
  });
});
