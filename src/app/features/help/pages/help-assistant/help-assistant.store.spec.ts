import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { HelpChatService } from '../../data-access/help-chat.service';
import { HelpAssistantStore } from './help-assistant.store';

function setup(): {
  store: HelpAssistantStore;
  currentUser: WritableSignal<{ id: string; role: string } | null>;
} {
  const currentUser = signal<{ id: string; role: string } | null>({ id: 'u1', role: 'STUDENT' });
  const close = (): { subscribe: () => void } => ({ subscribe: vi.fn() });
  TestBed.configureTestingModule({
    providers: [
      provideSpanishI18n(),
      { provide: AuthService, useValue: { currentUser, roles: signal('STUDENT') } },
      { provide: PermissionsService, useValue: { can: (): boolean => true } },
      { provide: HelpChatService, useValue: { ask: vi.fn(), close: vi.fn(close) } },
    ],
  });
  const store = TestBed.inject(HelpAssistantStore);
  TestBed.tick();
  return { store, currentUser };
}

describe('HelpAssistantStore', () => {
  it('forgets the conversation when another person signs in', () => {
    const { store, currentUser } = setup();
    store.chat.setDraft('hola');
    currentUser.set({ id: 'u2', role: 'STUDENT' });
    TestBed.tick();
    expect(store.chat.draft()).toBe('');
  });

  it('forgets it on logout and clears a forbidden failure', () => {
    const { store, currentUser } = setup();
    store.chat.failure.set('forbidden');
    currentUser.set(null);
    TestBed.tick();
    expect(store.chat.failure()).toBeNull();
    expect(store.visible()).toBe(true);
  });

  it('keeps it while the same person stays', () => {
    const { store, currentUser } = setup();
    store.chat.setDraft('hola');
    currentUser.set({ id: 'u1', role: 'STUDENT' });
    TestBed.tick();
    expect(store.chat.draft()).toBe('hola');
  });
});
