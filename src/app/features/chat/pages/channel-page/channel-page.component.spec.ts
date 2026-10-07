import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../../../core/auth/auth.service';
import { ChatConnectionService } from '../../data-access/chat-connection.service';
import type {
  ChatChannelDto,
  ChatChannelStatusEvent,
  ChatQueueError,
  IncomingChatMessage,
} from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { ChannelPageComponent } from './channel-page.component';

describe('ChannelPageComponent', () => {
  let fixture: ComponentFixture<ChannelPageComponent>;
  const channels = signal<ChatChannelDto[]>([
    { id: 'room-1', name: 'Comisión', status: 'ACTIVE', access: 'OPEN' },
  ]);
  const channelStatus = signal<ChatChannelStatusEvent | null>(null);
  const rejection = signal<ChatQueueError | null>(null);
  const transportError = signal<string | null>(null);
  const incomingMessage = signal<IncomingChatMessage | null>(null);

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function create(channelId = 'room-1'): Promise<void> {
    fixture = TestBed.createComponent(ChannelPageComponent);
    fixture.componentRef.setInput('channelId', channelId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    channels.set([{ id: 'room-1', name: 'Comisión', status: 'ACTIVE', access: 'OPEN' }]);
    channelStatus.set(null);
    rejection.set(null);
    transportError.set(null);
    incomingMessage.set(null);

    await TestBed.configureTestingModule({
      imports: [ChannelPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ChatService,
          useValue: {
            channels: {
              value: channels,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: (): undefined => undefined,
            },
          },
        },
        {
          provide: ChatConnectionService,
          useValue: {
            channelStatus,
            rejection,
            transportError,
            incomingMessage,
            connected: signal(true),
            open: (): undefined => undefined,
            close: (): undefined => undefined,
            send: (): undefined => undefined,
          },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'user-1' }) } },
      ],
    }).compileComponents();
  });

  it('shows the closed banner and disables the composer when the channel is READ_ONLY', async () => {
    channels.set([{ id: 'room-1', name: 'Comisión', status: 'READ_ONLY', access: 'OPEN' }]);
    await create();

    expect(host().textContent).toContain(
      'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.',
    );
    expect(host().querySelector('generic-textarea')?.getAttribute('aria-disabled')).toBe('true');
    const send = [...host().querySelectorAll('generic-button')].find(element =>
      element.textContent?.includes('Enviar'),
    );
    expect(send?.getAttribute('aria-disabled')).toBe('true');
    expect(host().querySelector('input[type="file"]')).toBeNull();
  });

  it('keeps the history visible when access becomes CLOSED', async () => {
    await create();
    fixture.componentInstance.messages.set([{ id: 'm1', text: 'historial', from: 'them' }]);
    channelStatus.set({ channelId: 'room-1', access: 'CLOSED' });
    fixture.detectChanges();

    expect(host().textContent).toContain('historial');
    expect(host().textContent).toContain(
      'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.',
    );
  });

  it('blocks a dropped file and announces that only text is allowed', async () => {
    await create();
    const file = new File(['x'], 'foto.png', { type: 'image/png' });
    const dataTransfer = { files: [file], items: [{ kind: 'file' }] } as unknown as DataTransfer;

    fixture.componentInstance.onDrop({
      preventDefault: () => undefined,
      dataTransfer,
    } as DragEvent);
    fixture.detectChanges();

    expect(host().textContent).toContain(
      'Solo se admite texto. Los archivos adjuntos no están permitidos.',
    );
    const alert = host().querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Solo se admite texto');
  });

  it('shows a queue rejection', async () => {
    await create();
    rejection.set({ status: 403 });
    fixture.detectChanges();

    expect(host().textContent).toContain('No tenés permiso para enviar en este canal.');
  });
});
