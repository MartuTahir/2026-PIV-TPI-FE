import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { type Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type DiscordUserOAuthResponse,
  type TelegramBindCodeResponse,
  type UpdatePersonalPreferencesRequest,
  type UserExternalAccountView,
} from '../../data-access/models/personal-preferences.model';
import { NotificationPreferencesService } from '../../data-access/services/notification-preferences.service';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { NotificationChannelsComponent } from './notification-channels.component';

const LINKED: UserExternalAccountView = {
  user_id: 'user-123',
  telegram_linked: true,
  telegram_chat_id_masked: '123***789',
  discord_linked: true,
  available_categories: ALL_NOTIFICATION_CATEGORIES,
  telegram_categories: ['GRADES', 'CHALLENGES'],
  discord_categories: ['ALERTS'],
  linked_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-15T15:00:00Z',
};

const UNLINKED: UserExternalAccountView = {
  ...LINKED,
  telegram_linked: false,
  telegram_chat_id_masked: null,
  discord_linked: false,
  telegram_categories: [],
  discord_categories: [],
};

describe('NotificationChannelsComponent', () => {
  let fixture: ComponentFixture<NotificationChannelsComponent>;
  let component: NotificationChannelsComponent;
  let preferences = signal<UserExternalAccountView | undefined>(LINKED);
  let loadError = signal<unknown>(undefined);
  let lastUpdate: UpdatePersonalPreferencesRequest | null;
  let reloads: number;
  const service = {
    /** Like `httpResource`, `value()` throws while `error()` is set. */
    createPreferencesResource: (): Record<string, unknown> => ({
      value: (): UserExternalAccountView | undefined => {
        if (loadError()) throw new Error('Resource is in an error state');
        return preferences();
      },
      hasValue: (): boolean => !loadError() && preferences() !== undefined,
      isLoading: (): boolean => false,
      error: loadError,
      reload: (): void => {
        reloads++;
      },
    }),
    generateTelegramBindCode: (): Observable<TelegramBindCodeResponse> =>
      of({ deep_link: 'https://t.me/tpi_bot?start=code', expires_at: '2026-10-20T12:00:00Z' }),
    issueDiscordOAuth: (): Observable<DiscordUserOAuthResponse> =>
      of({
        authorize_url: 'https://discord.com/oauth2/authorize?state=u1',
        expires_at: '2026-10-20T12:00:00Z',
      }),
    confirmDiscordOAuth: vi.fn().mockReturnValue(of(LINKED)),
    updatePreferences: (
      request: UpdatePersonalPreferencesRequest,
    ): Observable<UserExternalAccountView> => {
      lastUpdate = request;
      return of(LINKED);
    },
    unlinkTelegram: vi.fn((): Observable<void> => of(undefined)),
    unlinkDiscord: vi.fn((): Observable<void> => of(undefined)),
  };
  const toast = { info: vi.fn(), success: vi.fn(), error: vi.fn() };
  let mockWebPreferences: {
    loadPreferences: ReturnType<typeof vi.fn>;
    updatePreferences: ReturnType<typeof vi.fn>;
    isCategoryEnabled: ReturnType<typeof vi.fn>;
    setCategoryEnabled: ReturnType<typeof vi.fn>;
    soundEnabled: ReturnType<typeof vi.fn>;
    setSoundEnabled: ReturnType<typeof vi.fn>;
    chatSoundEnabled: ReturnType<typeof vi.fn>;
    setChatSoundEnabled: ReturnType<typeof vi.fn>;
    categories: ReturnType<typeof signal<Record<string, boolean>>>;
  };

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    preferences = signal<UserExternalAccountView | undefined>(LINKED);
    loadError = signal<unknown>(undefined);
    lastUpdate = null;
    reloads = 0;
    service.unlinkTelegram.mockClear();
    service.unlinkDiscord.mockClear();
    toast.info.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();

    mockWebPreferences = {
      loadPreferences: vi.fn(() =>
        of({
          categories: {
            MENSAJES: true,
            DESAFIOS: true,
            NOTAS: true,
            SUBASTAS: true,
            SISTEMA: true,
          },
          sound_enabled: true,
        }),
      ),
      updatePreferences: vi.fn(payload => of(payload)),
      isCategoryEnabled: vi.fn(() => true),
      setCategoryEnabled: vi.fn(),
      soundEnabled: vi.fn(() => true),
      setSoundEnabled: vi.fn(),
      chatSoundEnabled: vi.fn(() => true),
      setChatSoundEnabled: vi.fn(),
      categories: signal({
        MENSAJES: true,
        DESAFIOS: true,
        NOTAS: true,
        SUBASTAS: true,
        SISTEMA: true,
      }),
    };

    TestBed.configureTestingModule({
      imports: [NotificationChannelsComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PersonalPreferencesService, useValue: service },
        { provide: NotificationPreferencesService, useValue: mockWebPreferences },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(NotificationChannelsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows both channels and sound alerts with one row per category', () => {
    expect(host().querySelectorAll('.integration-card').length).toBe(3);
    expect(host().textContent).toContain('123***789');
    expect(host().textContent).toContain('Alertas Sonoras');
    expect(host().textContent).toContain('Sonido del chat');
    expect(host().querySelectorAll('.prefs-row:not(.prefs-head)').length).toBe(
      ALL_NOTIFICATION_CATEGORIES.length,
    );
    expect(component.isSelected('telegram', 'GRADES')).toBe(true);
    expect(component.isSelected('discord', 'GRADES')).toBe(false);
  });

  it('shows the load error with a retry when the channels cannot be read', () => {
    loadError.set(new Error('down'));
    fixture.detectChanges();

    const callout = host().querySelector('generic-callout');
    expect(callout?.textContent).toContain('Reintentar');
    expect(host().querySelector('.integration-grid')).toBeNull();
    expect(component.isDirty()).toBe(false);
  });

  it('offers to save only after a change, and saves the categories', () => {
    expect(host().querySelector('.save-bar')).toBeNull();

    component.setCategory('telegram', 'SYSTEM', true);
    fixture.detectChanges();
    expect(host().querySelector('.save-bar')?.textContent).toContain('Tenés cambios sin guardar');

    component.onSavePreferences();

    expect(lastUpdate?.telegram_categories).toEqual(['GRADES', 'CHALLENGES', 'SYSTEM']);
    expect(Object.hasOwn(lastUpdate ?? {}, 'discordWebhookUrl')).toBe(false);
    expect(reloads).toBe(1);
  });

  it('discards the local changes', () => {
    component.setCategory('discord', 'CHAT', true);
    component.discardChanges();
    fixture.detectChanges();

    expect(component.isDirty()).toBe(false);
    expect(host().querySelector('.save-bar')).toBeNull();
  });

  it('does not change a category of a channel that is not linked', () => {
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.setCategory('telegram', 'GRADES', true);

    expect(component.isSelected('telegram', 'GRADES')).toBe(false);
    expect(host().textContent).toContain('Vinculá un canal');
  });

  it('generates the Telegram link and shows it', () => {
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.onGenerateTelegramCode();
    fixture.detectChanges();

    expect(host().querySelector('a[href="tg://resolve?domain=tpi_bot&start=code"]')).not.toBeNull();
  });

  it('opens Discord OAuth and confirms the pasted return URL', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.onLinkDiscord();
    expect(open).toHaveBeenCalled();
    expect(component.discordReturnOpen()).toBe(true);

    component.confirmDiscordReturn('https://app.example/cb?state=u1&code=auth');
    expect(service.confirmDiscordOAuth).toHaveBeenCalledWith({ state: 'u1', code: 'auth' });
    open.mockRestore();
  });

  it('asks before unlinking and unlinks on confirm', () => {
    component.askUnlink('telegram');
    expect(component.unlinkConfirmOpen()).toBe(true);
    expect(component.unlinkModalTitle()).toBe('¿Desvincular cuenta de Telegram?');

    component.onConfirmUnlink();

    expect(service.unlinkTelegram).toHaveBeenCalledTimes(1);
    expect(reloads).toBe(1);
  });

  it('cancels an unlink without calling the backend', () => {
    component.askUnlink('discord');
    component.onCancelUnlink();

    expect(component.unlinkConfirmOpen()).toBe(false);
    expect(service.unlinkDiscord).not.toHaveBeenCalled();
  });

  it('displays DM unreachable warning when discord is linked but discord_dm_reachable is false', () => {
    preferences.set({
      ...LINKED,
      discord_linked: true,
      discord_dm_reachable: false,
    });
    fixture.detectChanges();

    expect(component.isDiscordDmUnreachable()).toBe(true);
    expect(host().textContent).toContain('Atención: mensajes directos no entregados');
    expect(host().textContent).toContain(
      'Habilitá mensajes directos del bot o unite al servidor del curso para recibir alertas.',
    );
  });

  describe('HU2/29 Web Preferences & Sound Alert Toggles', () => {
    it('calls updatePreferences on web category toggle and notifies success', () => {
      component.setWebCategory('CHAT', false);

      expect(mockWebPreferences.setCategoryEnabled).toHaveBeenCalledWith('MENSAJES', false);
      expect(mockWebPreferences.updatePreferences).toHaveBeenCalledWith(
        { categories: { MENSAJES: false } },
        { quiet: true },
      );
      expect(toast.success).toHaveBeenCalled();
    });

    it('reverts web category and shows error toast when API fails (CA6 / BR-01)', () => {
      mockWebPreferences.isCategoryEnabled.mockReturnValueOnce(true);
      mockWebPreferences.updatePreferences.mockReturnValueOnce(
        throwError(() => new Error('HTTP 500 Server Error')),
      );

      component.setWebCategory('CHAT', false);

      expect(mockWebPreferences.setCategoryEnabled).toHaveBeenNthCalledWith(1, 'MENSAJES', false);
      expect(mockWebPreferences.setCategoryEnabled).toHaveBeenNthCalledWith(2, 'MENSAJES', true);
      expect(toast.error).toHaveBeenCalled();
    });

    it('saves the chat sound apart from the global sound', () => {
      component.setChatSoundEnabled(false);
      expect(mockWebPreferences.setChatSoundEnabled).toHaveBeenCalledWith(false);
      expect(mockWebPreferences.updatePreferences).toHaveBeenCalledWith(
        { chat_sound_enabled: false },
        { quiet: true },
      );
      expect(mockWebPreferences.setSoundEnabled).not.toHaveBeenCalled();
    });

    it('puts the chat sound back when it cannot be saved', () => {
      mockWebPreferences.updatePreferences.mockReturnValueOnce(throwError(() => new Error('down')));
      component.setChatSoundEnabled(false);
      expect(mockWebPreferences.setChatSoundEnabled).toHaveBeenLastCalledWith(true);
      expect(toast.error).toHaveBeenCalled();
    });

    it('calls updatePreferences on sound toggle and notifies success (CA4)', () => {
      component.setSoundEnabled(false);

      expect(mockWebPreferences.setSoundEnabled).toHaveBeenCalledWith(false);
      expect(mockWebPreferences.updatePreferences).toHaveBeenCalledWith(
        { sound_enabled: false },
        { quiet: true },
      );
      expect(toast.success).toHaveBeenCalled();
    });

    it('reverts sound toggle and shows error toast when API fails (CA6 / BR-01)', () => {
      mockWebPreferences.soundEnabled.mockReturnValueOnce(true);
      mockWebPreferences.updatePreferences.mockReturnValueOnce(
        throwError(() => new Error('Network timeout')),
      );

      component.setSoundEnabled(false);

      expect(mockWebPreferences.setSoundEnabled).toHaveBeenNthCalledWith(1, false);
      expect(mockWebPreferences.setSoundEnabled).toHaveBeenNthCalledWith(2, true);
      expect(toast.error).toHaveBeenCalled();
    });
  });
});
