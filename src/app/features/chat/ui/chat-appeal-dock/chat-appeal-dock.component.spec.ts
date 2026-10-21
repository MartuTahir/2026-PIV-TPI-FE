import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatService } from '../../data-access/chat.service';
import { ChatAppealDockComponent } from './chat-appeal-dock.component';

describe('ChatAppealDockComponent', () => {
  let fixture: ComponentFixture<ChatAppealDockComponent>;
  let dock: ChatAppealDockComponent;
  const chat = { submitAppeal: vi.fn() };
  const toast = { success: vi.fn() };

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    chat.submitAppeal.mockReset();
    toast.success.mockReset();
    await TestBed.configureTestingModule({
      imports: [ChatAppealDockComponent],
      providers: [
        { provide: ChatService, useValue: chat },
        { provide: ToastService, useValue: toast },
        provideSpanishI18n(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatAppealDockComponent);
    dock = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('stays out of the layout while no appeal is being written', () => {
    expect(host().hasAttribute('hidden')).toBe(true);
    expect(host().querySelector('app-chat-message-appeal-form')).toBeNull();
  });

  it('shows the form in place, without a modal, when a message is appealed', () => {
    dock.open('server-msg-1');
    fixture.detectChanges();

    expect(host().hasAttribute('hidden')).toBe(false);
    expect(host().querySelector('app-chat-message-appeal-form')).not.toBeNull();
    expect(host().querySelector('generic-modal')).toBeNull();
  });

  it('gives the focus back to the action that opened it when the form closes', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    dock.open('server-msg-1');
    fixture.detectChanges();
    dock.close();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().querySelector('app-chat-message-appeal-form')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('sends the appeal, closes the form and marks the message as pending', () => {
    chat.submitAppeal.mockReturnValue(of({}));
    dock.open('server-msg-1');
    fixture.detectChanges();

    dock.submit({ messageId: 'server-msg-1', reason: 'Revisen este bloqueo, por favor.' });
    fixture.detectChanges();

    expect(chat.submitAppeal).toHaveBeenCalledWith(
      'server-msg-1',
      'Revisen este bloqueo, por favor.',
    );
    expect(toast.success).toHaveBeenCalledOnce();
    expect(dock.isPending('server-msg-1')).toBe(true);
    expect(host().querySelector('app-chat-message-appeal-form')).toBeNull();
  });
});
