import '@angular/compiler';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by the test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  ChatPanelDataService,
  ChatPanelDataStatus,
} from '../../data-access/chat-panel-data.service';
import { PanelCourse, PanelRow } from '../../data-access/chat-panel.logic';
import { ChatPanelTab } from '../../data-access/chat-panel.models';
import { ChatPanelStateService } from '../../data-access/chat-panel-state.service';
import { ChatPanelListComponent } from '../../ui/chat-panel-list/chat-panel-list.component';
import { ChatPanelPageComponent } from './chat-panel-page.component';

const COURSES: readonly PanelCourse[] = [
  { id: 'c1', name: 'Matemática', unread: 0 },
  { id: 'c2', name: 'Física', unread: 4 },
];

const DIRECT_ROW: PanelRow = {
  key: 'direct:1',
  target: { kind: 'direct', conversationId: '1' },
  title: 'Ana Pérez',
  isGroup: false,
  isProfessor: false,
  memberCount: null,
  unread: 0,
};

class ChatPanelDataServiceStub {
  readonly status = signal<ChatPanelDataStatus>('idle');
  readonly conversationsFailed = signal(false);
  readonly courses = signal<readonly PanelCourse[]>([]);
  readonly load = vi.fn((): void => this.status.set('loading'));
  readonly reload = vi.fn((): void => this.status.set('loading'));
  readonly rowsFor = vi.fn((_courseId: string, tab: ChatPanelTab): readonly PanelRow[] =>
    tab === 'individual' ? [DIRECT_ROW] : [],
  );
}

describe('ChatPanelPageComponent', () => {
  let fixture: ComponentFixture<ChatPanelPageComponent>;
  let element: HTMLElement;
  let state: ChatPanelStateService;
  let data: ChatPanelDataServiceStub;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatPanelPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ChatPanelDataService, useClass: ChatPanelDataServiceStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPanelPageComponent);
    element = fixture.nativeElement as HTMLElement;
    state = TestBed.inject(ChatPanelStateService);
    data = TestBed.inject(ChatPanelDataService) as unknown as ChatPanelDataServiceStub;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads the data once when the panel opens while idle', async () => {
    expect(data.load).not.toHaveBeenCalled();

    state.open();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(data.load).toHaveBeenCalledTimes(1);

    fixture.detectChanges();
    await fixture.whenStable();

    expect(data.load).toHaveBeenCalledTimes(1);
  });

  it('does not load the data while the panel stays closed', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    expect(data.load).not.toHaveBeenCalled();
  });

  it('selects the first course once the data is ready with no selection', async () => {
    expect(state.courseId()).toBeNull();

    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(state.courseId()).toBe('c1');
  });

  it('reselects the first course when the selected one is no longer available', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(state.courseId()).toBe('c1');

    data.courses.set([COURSES[1]]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(state.courseId()).toBe('c2');
  });

  it('keeps the selected course when it is still available', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    state.selectCourse('c2');
    data.courses.set(COURSES);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(state.courseId()).toBe('c2');
  });

  it('opens the row target when the list emits a row selection', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    const row = element.querySelector<HTMLButtonElement>('.conv-item');
    expect(row).not.toBeNull();
    row?.click();
    fixture.detectChanges();

    expect(state.target()).toEqual({ kind: 'direct', conversationId: '1' });
  });

  it('selects the course when the picker emits a course', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    const trigger = element.querySelector<HTMLButtonElement>('.picker-trigger');
    expect(trigger).not.toBeNull();
    trigger?.click();
    fixture.detectChanges();

    const options = element.querySelectorAll<HTMLButtonElement>('.picker-option');
    expect(options.length).toBe(2);

    options[1].click();
    fixture.detectChanges();

    expect(state.courseId()).toBe('c2');
  });

  it('changes the tab through the state service', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    const list = fixture.debugElement.query(By.directive(ChatPanelListComponent));
    expect(list).not.toBeNull();
    (list.componentInstance as ChatPanelListComponent).tabChange.emit('group');
    fixture.detectChanges();

    expect(state.tab()).toBe('group');
  });

  it('reports the error state when the conversations request failed', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    data.conversationsFailed.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const list = fixture.debugElement.query(By.directive(ChatPanelListComponent));
    expect(list).not.toBeNull();
    expect((list.componentInstance as ChatPanelListComponent).status()).toBe('error');
  });

  it('reloads the data when the list asks for a retry', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    data.conversationsFailed.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const list = fixture.debugElement.query(By.directive(ChatPanelListComponent));
    (list.componentInstance as ChatPanelListComponent).retry.emit();
    fixture.detectChanges();

    expect(data.reload).toHaveBeenCalledTimes(1);
  });

  it('reports loading while the data is not ready yet', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const list = fixture.debugElement.query(By.directive(ChatPanelListComponent));
    expect(list).not.toBeNull();
    expect((list.componentInstance as ChatPanelListComponent).status()).toBe('loading');
  });

  it('shows the no-courses empty state when ready without courses', async () => {
    data.courses.set([]);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.querySelector('app-chat-panel-list')).toBeNull();
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
  });

  it('sends the selected course and its unread total to the picker', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    state.selectCourse('c1');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.querySelector('.picker-trigger')).not.toBeNull();
    expect(element.textContent).toContain('Matemática');
    expect(element.textContent).toContain('+4 en otros');
  });

  it('projects the picker into the panel tools slot and the list into the panel body', async () => {
    data.courses.set(COURSES);
    data.status.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    const tools = element.querySelector('.panel-tools');
    const body = element.querySelector('.panel-body');

    expect(tools?.querySelector('app-chat-panel-course-picker')).not.toBeNull();
    expect(tools?.querySelector('app-chat-panel-list')).toBeNull();
    expect(body?.querySelector('app-chat-panel-list')).not.toBeNull();
    expect(body?.querySelector('app-chat-panel-course-picker')).toBeNull();
  });
});
