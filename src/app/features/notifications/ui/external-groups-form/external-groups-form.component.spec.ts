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

  it('renders a spinner only while saving', async () => {
    fixture.componentRef.setInput('saving', false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().querySelector('generic-spinner')).toBeNull();

    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().querySelector('generic-spinner')).not.toBeNull();
  });

  it('initializes invite and thread fields with provided initial values', async () => {
    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 12345);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.telegramInviteUrl()).toBe('https://t.me/course');
    expect(component.telegramThreadId()).toBe('12345');
  });

  it('emits payload with telegram fields', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramUrl', 'https://t.me/course');
    fixture.componentRef.setInput('initialTelegramThreadId', 999);
    fixture.detectChanges();
    await fixture.whenStable();

    component.submit();

    expect(emitted).toEqual({
      telegram_invite_url: 'https://t.me/course',
      telegram_thread_id: 999,
    });
  });

  it('converts empty or invalid thread fields to null', async () => {
    let emitted: UpdateExternalGroupRequest | undefined;
    component.saved.subscribe(payload => {
      emitted = payload;
    });

    fixture.componentRef.setInput('initialTelegramThreadId', null);
    fixture.detectChanges();
    await fixture.whenStable();

    component.telegramThreadId.set('not-a-number');
    component.submit();

    expect(emitted?.telegram_thread_id).toBeNull();
  });

  it('emits requestBindCode when clicking generate bind-code button', async () => {
    let requested = false;
    component.requestBindCode.subscribe(() => {
      requested = true;
    });

    fixture.detectChanges();
    await fixture.whenStable();

    const buttons = [...host().querySelectorAll('generic-button')];
    const bindBtn = buttons.find(btn => btn.textContent?.includes('Generar código de vinculación'));
    bindBtn?.dispatchEvent(new Event('click'));

    expect(requested).toBe(true);
  });

  it('displays bind code deep link and expiration when bind response is provided', async () => {
    const bindData: TelegramBindCodeResponse = {
      deep_link: 'https://t.me/tpi_utn_bot?start=secret_bind',
      expires_at: '2026-10-25 18:00',
    };
    fixture.componentRef.setInput('bind', bindData);
    fixture.detectChanges();
    await fixture.whenStable();

    const link = host().querySelector('.groups-code a');
    expect(link).not.toBeNull();
    // The t.me link opens straight in the Telegram app.
    expect(link?.getAttribute('href')).toBe('tg://resolve?domain=tpi_utn_bot&start=secret_bind');
    expect(host().textContent).toContain(bindData.expires_at);
  });
});
