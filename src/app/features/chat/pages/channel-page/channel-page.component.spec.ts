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
  const linkState = signal<'connected' | 'reconnecting' | 'offline'>('connected');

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

  afterEach(() => {
    fixture?.destroy();
  });

  beforeEach(async () => {
    channels.set([{ id: 'room-1', name: 'Comisión', status: 'ACTIVE', access: 'OPEN' }]);
    channelStatus.set(null);
    rejection.set(null);
    transportError.set(null);
    incomingMessage.set(null);
    linkState.set('connected');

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
            linkState,
            open: (): undefined => undefined,
            close: (): undefined => undefined,
            send: (): string => 'client-1',
            clearPendingIfEcho: (): boolean => false,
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
    expect(host().querySelector('generic-textarea')?.getAttribute('aria-describedby')).toBe(
      'chat-closed-banner',
    );
    expect(host().querySelector('textarea')?.getAttribute('aria-describedby')).toBe(
      'chat-closed-banner',
    );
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

  it('does not paint a bubble when the STOMP send returns', async () => {
    await create();
    fixture.componentInstance.draft.set('hola');
    fixture.detectChanges();
    fixture.componentInstance.send();

    expect(fixture.componentInstance.messages()).toEqual([]);
    expect(fixture.componentInstance.draft()).toBe('hola');
  });

  it('paints one bubble when the same live message arrives twice', async () => {
    await create();
    incomingMessage.set({
      messageId: 'm1',
      channelId: 'room-1',
      authorId: 'user-2',
      body: 'hola',
    });
    fixture.detectChanges();
    incomingMessage.set({
      messageId: 'm1',
      channelId: 'room-1',
      authorId: 'user-2',
      body: 'hola',
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.messages()).toEqual([
      { id: 'm1', text: 'hola', from: 'them' },
    ]);
  });

  it('ignores a READ_ONLY notice for another room', async () => {
    await create();
    channelStatus.set({ channelId: 'room-2', status: 'READ_ONLY' });
    fixture.detectChanges();

    expect(host().textContent).not.toContain(
      'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.',
    );
  });

  it('closes the room when the broker reports ROOM_CLOSED and keeps the history', async () => {
    await create();
    fixture.componentInstance.messages.set([{ id: 'm1', text: 'historial', from: 'them' }]);
    rejection.set({ status: 422, code: 'ROOM_CLOSED' });
    fixture.detectChanges();

    expect(host().textContent).toContain('historial');
    expect(host().textContent).toContain(
      'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.',
    );
    expect(host().textContent).not.toContain('El mensaje no es válido.');
  });

  it('shows the unsupported-content notice', async () => {
    await create();
    rejection.set({ status: 422, code: 'UNSUPPORTED_CONTENT' });
    fixture.detectChanges();

    expect(host().textContent).toContain('Formato de contenido no admitido.');
  });

  it('announces the live connection', async () => {
    await create();

    expect(host().textContent).toContain('Conectado');
    expect(host().querySelector('.thread__connection')?.getAttribute('aria-live')).toBe('polite');
    expect(host().querySelector('.thread__presence')).toBeNull();
  });

  it('shows a queue rejection', async () => {
    await create();
    rejection.set({ status: 403 });
    fixture.detectChanges();

    expect(host().textContent).toContain('No tenés permiso para enviar en este canal.');
  });
});
