import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../../data-access/models/personal-preferences.model';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { PersonalNotificationPreferencesComponent } from './personal-notification-preferences.component';

describe('PersonalNotificationPreferencesComponent', () => {
  let fixture: ComponentFixture<PersonalNotificationPreferencesComponent>;
  let component: PersonalNotificationPreferencesComponent;
  let compiled: HTMLElement;

  const mockPreferences: UserExternalAccountView = {
    user_id: 'user-123',
    telegram_linked: true,
    telegram_chat_id_masked: '123***789',
    discord_linked: true,
    discord_webhook_url_masked: 'https://discord.com/api/webhooks/123/abc***',
    available_categories: ALL_NOTIFICATION_CATEGORIES,
    telegram_categories: ['GRADES', 'CHALLENGES'],
    discord_categories: ['ALERTS', 'SYSTEM'],
    linked_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-10-15T15:00:00Z',
  };

  const unlinkedPreferences: UserExternalAccountView = {
    user_id: 'user-123',
    telegram_linked: false,
    telegram_chat_id_masked: null,
    discord_linked: false,
    discord_webhook_url_masked: null,
    available_categories: ALL_NOTIFICATION_CATEGORIES,
    telegram_categories: [],
    discord_categories: [],
    linked_at: null,
    updated_at: null,
  };

  const bindResponse: TelegramBindCodeResponse = {
    deep_link: 'https://t.me/tpi_bot?start=secret_bind_code',
    expires_at: '2026-10-20T12:00:00Z',
  };

  let preferencesSignal = signal<UserExternalAccountView | undefined>(mockPreferences);
  let reloadCount = 0;
  let lastUpdateRequest: UpdatePersonalPreferencesRequest | null = null;
  let generateBindCodeCalls = 0;
  let unlinkTelegramCalls = 0;
  let unlinkDiscordCalls = 0;
  let toastMessages: { message: string; tone?: string }[] = [];

  const mockToastService = {
    show: vi.fn((message: string, options?: { tone?: string }) => {
      toastMessages.push({ message, tone: options?.tone });
      return 'toast-id';
    }),
    info: vi.fn((message: string) => {
      toastMessages.push({ message, tone: 'info' });
      return 'toast-id';
    }),
    success: vi.fn((message: string) => {
      toastMessages.push({ message, tone: 'success' });
      return 'toast-id';
    }),
    error: vi.fn((message: string) => {
      toastMessages.push({ message, tone: 'error' });
      return 'toast-id';
    }),
  };

  const mockPreferencesService = {
    createPreferencesResource: (): {
      value: typeof preferencesSignal;
      isLoading: () => boolean;
      error: () => undefined;
      reload: () => void;
    } => ({
      value: preferencesSignal,
      isLoading: (): boolean => false,
      error: (): undefined => undefined,
      reload: (): void => {
        reloadCount++;
      },
    }),
    generateTelegramBindCode: (): Observable<TelegramBindCodeResponse> => {
      generateBindCodeCalls++;
      return of(bindResponse);
    },
    updatePreferences: (
      req: UpdatePersonalPreferencesRequest,
    ): Observable<UserExternalAccountView> => {
      lastUpdateRequest = req;
      return of({
        ...mockPreferences,
        telegram_categories: req.telegram_categories ?? [],
        discord_categories: req.discord_categories ?? [],
      });
    },
    unlinkTelegram: (): Observable<void> => {
      unlinkTelegramCalls++;
      return of(undefined);
    },
    unlinkDiscord: (): Observable<void> => {
      unlinkDiscordCalls++;
      return of(undefined);
    },
  };

  beforeEach(async () => {
    preferencesSignal = signal<UserExternalAccountView | undefined>(mockPreferences);
    reloadCount = 0;
    lastUpdateRequest = null;
    generateBindCodeCalls = 0;
    unlinkTelegramCalls = 0;
    unlinkDiscordCalls = 0;
    toastMessages = [];

    await TestBed.configureTestingModule({
      imports: [PersonalNotificationPreferencesComponent],
      providers: [
        provideSpanishI18n(),
        { provide: PersonalPreferencesService, useValue: mockPreferencesService },
        { provide: ToastService, useValue: mockToastService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonalNotificationPreferencesComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders initial state with active channel accounts and category selections', () => {
    const title = compiled.querySelector('#personal-prefs-title');
    expect(title?.textContent?.trim()).toContain('Canales de Notificación Personales (1:1)');

    const channelCards = compiled.querySelectorAll('.channel-card');
    expect(channelCards.length).toBe(2);

    // The chat id is technical: "linked" says enough.
    expect(compiled.textContent).not.toContain('123***789');
    expect(compiled.textContent).toContain('https://discord.com/api/webhooks/123/abc***');

    expect(component.isTelegramCategorySelected('GRADES')).toBe(true);
    expect(component.isTelegramCategorySelected('CHALLENGES')).toBe(true);
    expect(component.isTelegramCategorySelected('SYSTEM')).toBe(false);

    expect(component.isDiscordCategorySelected('ALERTS')).toBe(true);
    expect(component.isDiscordCategorySelected('SYSTEM')).toBe(true);
    expect(component.isDiscordCategorySelected('GRADES')).toBe(false);
  });

  it('generates a Telegram bind link and renders the callout with deep link', () => {
    preferencesSignal.set(unlinkedPreferences);
    fixture.detectChanges();

    component.onGenerateTelegramCode();
    fixture.detectChanges();

    expect(generateBindCodeCalls).toBe(1);
    expect(component.telegramDeepLink()).toBe('https://t.me/tpi_bot?start=secret_bind_code');

    const callout = compiled.querySelector('.channel-card-callout');
    expect(callout).toBeTruthy();
    expect(callout?.textContent).toContain('Abrir en Telegram');
    expect(toastMessages.some(t => t.tone === 'info')).toBe(true);
  });

  it('toggles category selection in the matrix and dispatches updatePreferences on save', () => {
    expect(component.isTelegramCategorySelected('SYSTEM')).toBe(false);
    component.toggleTelegramCategory('SYSTEM');
    expect(component.isTelegramCategorySelected('SYSTEM')).toBe(true);

    component.onDiscordWebhookChange('https://discord.com/api/webhooks/new-webhook');

    component.onSavePreferences();
    fixture.detectChanges();

    expect(lastUpdateRequest).toBeTruthy();
    expect(lastUpdateRequest?.discord_webhook_url).toBe(
      'https://discord.com/api/webhooks/new-webhook',
    );
    expect(lastUpdateRequest?.telegram_categories).toContain('SYSTEM');
    expect(lastUpdateRequest?.telegram_categories).toContain('GRADES');
    expect(reloadCount).toBe(1);
    expect(toastMessages.some(t => t.tone === 'success')).toBe(true);
  });

  it('unlinks Telegram account, shows toast feedback, and reloads preferences', () => {
    component.onUnlinkTelegram();
    fixture.detectChanges();

    expect(unlinkTelegramCalls).toBe(1);
    expect(reloadCount).toBe(1);
    expect(toastMessages.some(t => t.tone === 'success')).toBe(true);
  });

  it('unlinks Discord webhook, shows toast feedback, and reloads preferences', () => {
    component.onUnlinkDiscord();
    fixture.detectChanges();

    expect(unlinkDiscordCalls).toBe(1);
    expect(reloadCount).toBe(1);
    expect(toastMessages.some(t => t.tone === 'success')).toBe(true);
  });

  it('opens confirmation modal when askUnlinkTelegram is called and confirms unlink', () => {
    component.askUnlinkTelegram();
    fixture.detectChanges();

    expect(component.unlinkConfirmOpen()).toBe(true);
    expect(component.unlinkTarget()).toBe('telegram');
    expect(component.unlinkModalTitle()).toBe('¿Desvincular cuenta de Telegram?');

    component.onConfirmUnlink();
    fixture.detectChanges();

    expect(component.unlinkConfirmOpen()).toBe(false);
    expect(component.unlinkTarget()).toBeNull();
    expect(unlinkTelegramCalls).toBe(1);
  });

  it('opens confirmation modal when askUnlinkDiscord is called and cancels unlink', () => {
    component.askUnlinkDiscord();
    fixture.detectChanges();

    expect(component.unlinkConfirmOpen()).toBe(true);
    expect(component.unlinkTarget()).toBe('discord');
    expect(component.unlinkModalTitle()).toBe('¿Desvincular Webhook de Discord?');

    component.onCancelUnlink();
    fixture.detectChanges();

    expect(component.unlinkConfirmOpen()).toBe(false);
    expect(component.unlinkTarget()).toBeNull();
    expect(unlinkDiscordCalls).toBe(0);
  });
});
