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

  it('initializes thread fields with provided initial values', async () => {
    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 12345);
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course');
    fixture.componentRef.setInput(
      'initialDiscordWebhookUrl',
      'https://discord.com/api/webhooks/xyz',
    );
    fixture.componentRef.setInput('initialDiscordThreadId', '987654321');
    fixture.componentRef.setInput('initialDiscordThreadName', 'notificaciones-cursada');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.telegramInviteUrl()).toBe('https://t.me/course');
    expect(component.telegramThreadId()).toBe('12345');
    expect(component.discordInviteUrl()).toBe('https://discord.gg/course');
    expect(component.discordWebhookUrl()).toBe('https://discord.com/api/webhooks/xyz');
    expect(component.discordThreadId()).toBe('987654321');
    expect(component.discordThreadName()).toBe('notificaciones-cursada');
  });

  it('emits saved payload with converted numeric telegram_thread_id and trimmed string discord threads', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 999);
    fixture.componentRef.setInput('initialDiscordUrl', 'https://discord.gg/course');
    fixture.componentRef.setInput(
      'initialDiscordWebhookUrl',
      'https://discord.com/api/webhooks/xyz',
    );
    fixture.componentRef.setInput('initialDiscordThreadId', 'thread-123');
    fixture.componentRef.setInput('initialDiscordThreadName', 'general');
    fixture.detectChanges();
    await fixture.whenStable();

    component.submit();

    expect(emitted).toEqual({
      telegram_invite_url: 'https://t.me/course',
      telegram_thread_id: 999,
      discord_invite_url: 'https://discord.gg/course',
      discord_webhook_url: 'https://discord.com/api/webhooks/xyz',
      discord_thread_id: 'thread-123',
      discord_thread_name: 'general',
    });
  });

  it('converts empty or invalid non-numeric telegram_thread_id and empty discord strings to null', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramThreadId', null);
    fixture.componentRef.setInput('initialDiscordThreadId', null);
    fixture.componentRef.setInput('initialDiscordThreadName', null);
    fixture.detectChanges();
    await fixture.whenStable();

    component.telegramThreadId.set('not-a-number');
    component.discordThreadId.set('   ');
    component.discordThreadName.set('');
    component.submit();

    expect(emitted?.telegram_thread_id).toBeNull();
    expect(emitted?.discord_thread_id).toBeNull();
    expect(emitted?.discord_thread_name).toBeNull();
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
      deep_link: 'https://t.me/bot?start=secret_bind',
      expires_at: '2026-10-25 18:00',
    };
    fixture.componentRef.setInput('bind', bindData);
    fixture.detectChanges();
    await fixture.whenStable();

    const link = host().querySelector('.groups-code a');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe(bindData.deep_link);
    expect(host().textContent).toContain(bindData.expires_at);
  });
});
