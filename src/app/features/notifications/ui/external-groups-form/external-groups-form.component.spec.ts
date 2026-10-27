import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n, spanishSubset } from '../../../../core/i18n/i18n-testing';
import type {
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { ExternalGroupsFormComponent } from './external-groups-form.component';

describe('ExternalGroupsFormComponent', () => {
  let fixture: ComponentFixture<ExternalGroupsFormComponent>;
  let component: ExternalGroupsFormComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExternalGroupsFormComponent],
      providers: [provideFakeI18n(spanishSubset('notifications'))],
    }).compileComponents();

    fixture = TestBed.createComponent(ExternalGroupsFormComponent);
    component = fixture.componentInstance;
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('initializes invite and thread fields with provided initial values', async () => {
    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 12345);
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course');
    fixture.componentRef.setInput('initialDiscordThreadId', '987654321');
    fixture.componentRef.setInput('initialDiscordThreadName', 'notificaciones-cursada');
    fixture.componentRef.setInput('initialDiscordChannelId', '111');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.telegramInviteUrl()).toBe('https://t.me/course');
    expect(component.telegramThreadId()).toBe('12345');
    expect(component.discordInviteUrl()).toBe('https://discord.gg/course');
    expect(component.discordThreadId()).toBe('987654321');
    expect(component.discordThreadName()).toBe('notificaciones-cursada');
    expect(component.discordChannelId()).toBe('111');
  });

  it('emits a camelCase payload without a webhook', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 999);
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course');
    fixture.componentRef.setInput('initialDiscordThreadId', 'thread-123');
    fixture.componentRef.setInput('initialDiscordThreadName', 'general');
    fixture.componentRef.setInput('initialDiscordChannelId', 'chan-1');
    fixture.detectChanges();
    await fixture.whenStable();

    component.submit();

    expect(emitted).toEqual({
      telegram_invite_url: 'https://t.me/course',
      telegram_thread_id: 999,
      discord_invite_url: 'https://discord.gg/course',
      discord_thread_id: 'thread-123',
      discord_thread_name: 'general',
      discord_channel_id: 'chan-1',
    });
    expect(Object.hasOwn(emitted ?? {}, 'discordWebhookUrl')).toBe(false);
  });

  it('converts empty thread fields to null', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramThreadId', null);
    fixture.componentRef.setInput('initialDiscordThreadId', null);
    fixture.componentRef.setInput('initialDiscordThreadName', null);
    fixture.detectChanges();
    await fixture.whenStable();

    component.telegramThreadId.set('  ');
    component.discordThreadId.set('   ');
    component.discordThreadName.set('');
    component.submit();

    expect(emitted?.telegram_thread_id).toBeNull();
    expect(emitted?.discord_thread_id).toBeNull();
    expect(emitted?.discord_thread_name).toBeNull();
  });

  it('does not save a Telegram topic that is not a number, so the saved one is kept', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });
    fixture.componentRef.setInput('initialTelegramThreadId', 42);
    fixture.detectChanges();
    await fixture.whenStable();

    component.telegramThreadId.set('tema-42');
    component.submit();
    fixture.detectChanges();

    expect(emitted).toBeUndefined();
    expect(component.telegramThreadIdError()).toBe(
      'notifications.externalGroups.telegramThreadIdInvalid',
    );
    expect(host().textContent).toContain('Escribí solo el número del tema');

    component.telegramThreadId.set('43');
    component.submit();
    expect(emitted?.telegram_thread_id).toBe(43);
  });

  it('keeps what the person typed when the saved groups are read again', async () => {
    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course');
    fixture.detectChanges();
    await fixture.whenStable();

    component.telegramInviteUrl.set('https://t.me/new-course');
    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course-2');
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course-2');
    fixture.detectChanges();

    expect(component.telegramInviteUrl()).toBe('https://t.me/new-course');
    expect(component.discordInviteUrl()).toBe('https://discord.gg/course-2');
  });

  it('emits requestDiscordInvite when clicking invite bot', async () => {
    let requested = false;
    component.requestDiscordInvite.subscribe(() => {
      requested = true;
    });

    fixture.detectChanges();
    await fixture.whenStable();

    const buttons = [...host().querySelectorAll('generic-button')];
    const inviteBtn = buttons.find(btn => btn.textContent?.includes('Invitar bot a Discord'));
    inviteBtn?.dispatchEvent(new Event('click'));

    expect(requested).toBe(true);
  });

  it('emits requestBindCode when clicking generate bind-code button', async () => {
    let requested = false;
    component.requestBindCode.subscribe(() => {
      requested = true;
    });

    fixture.detectChanges();
    await fixture.whenStable();

    const buttons = [...host().querySelectorAll('generic-button')];
    const bindBtn = buttons.find(btn => btn.textContent?.includes('Generar bind-code'));
    bindBtn?.dispatchEvent(new Event('click'));

    expect(requested).toBe(true);
  });

  it('displays bind code deep link and expiration when bind response is provided', async () => {
    const bindData: TelegramBindCodeResponse = {
      deep_link: 'https://t.me/tpi_utn_bot?start=secret_bind',
      expires_at: '2026-10-25T21:00:00Z',
    };
    fixture.componentRef.setInput('bind', bindData);
    fixture.detectChanges();
    await fixture.whenStable();

    const link = host().querySelector('.groups-code a');
    expect(link).not.toBeNull();
    // The t.me link opens straight in the Telegram app.
    expect(link?.getAttribute('href')).toBe('tg://resolve?domain=tpi_utn_bot&start=secret_bind');
    // The expiry is shown with the platform's date format and zone, never as the raw ISO text.
    expect(host().textContent).not.toContain(bindData.expires_at);
    expect(host().textContent).toContain('25/10/2026 18:00');
  });
});
