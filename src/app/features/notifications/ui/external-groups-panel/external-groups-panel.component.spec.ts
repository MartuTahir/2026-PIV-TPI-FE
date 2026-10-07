import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import type {
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { ExternalGroupsPanelComponent } from './external-groups-panel.component';

const readyView: ExternalGroupView = {
  telegram_join_url: 'https://t.me/piv',
  discord_join_url: 'https://discord.gg/piv',
  telegram_ready: true,
  discord_ready: true,
};

describe('ExternalGroupsPanelComponent', () => {
  let fixture: ComponentFixture<ExternalGroupsPanelComponent>;
  const view = signal<ExternalGroupView | undefined>(readyView);
  const bind: TelegramBindCodeResponse = {
    deep_link: 'https://t.me/bot?start=abc',
    expires_at: '2026-10-08T12:00:00Z',
  };

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function create(canConfigure: boolean): Promise<void> {
    fixture = TestBed.createComponent(ExternalGroupsPanelComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('canConfigure', canConfigure);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    view.set(readyView);
    await TestBed.configureTestingModule({
      imports: [ExternalGroupsPanelComponent],
      providers: [
        {
          provide: ExternalGroupsService,
          useValue: {
            watch: (): {
              value: typeof view;
              isLoading: () => boolean;
              error: () => undefined;
              reload: () => undefined;
            } => ({
              value: view,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: (): undefined => undefined,
            }),
            save: (): Observable<ExternalGroupView> => of(readyView),
            createBindCode: (): Observable<TelegramBindCodeResponse> => of(bind),
          },
        },
      ],
    }).compileComponents();
  });

  it('shows only the ready join links to a student', async () => {
    await create(false);

    const links = [...host().querySelectorAll('a')];
    expect(links.map(link => link.textContent?.trim())).toEqual([
      'Unirme a Telegram',
      'Unirme a Discord',
    ]);
    for (const link of links) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(host().querySelector('generic-input')).toBeNull();
    expect(host().textContent).not.toContain('Webhook de Discord');
  });

  it('hides a join link when that network is not ready', async () => {
    view.set({ ...readyView, telegram_ready: false, discord_ready: false });
    await create(false);

    expect(host().querySelector('a')).toBeNull();
  });

  it('lets a docente edit the invite urls, save, and open the Telegram bind link', async () => {
    await create(true);

    expect(host().textContent).toContain('Invitación de Telegram');
    expect(host().textContent).toContain('Invitación de Discord');
    expect(host().textContent).toContain('Webhook de Discord');
    expect(host().textContent).toContain('Guardar grupos');

    const bindButton = [...host().querySelectorAll('button, generic-button')].find(element =>
      element.textContent?.includes('Generar bind-code'),
    );
    bindButton?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const deepLink = [...host().querySelectorAll('a')].find(link =>
      link.textContent?.includes('Vincular bot de Telegram'),
    );
    expect(deepLink?.getAttribute('href')).toBe(bind.deep_link);
    expect(deepLink?.getAttribute('target')).toBe('_blank');
    expect(deepLink?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('sends the three docente fields when the form is saved', async () => {
    let payload: UpdateExternalGroupRequest | undefined;
    const service = TestBed.inject(ExternalGroupsService);
    service.save = (courseId, update): Observable<ExternalGroupView> => {
      expect(courseId).toBe('course-1');
      payload = update;
      return of(readyView);
    };

    await create(true);
    const form = host().querySelector('form');
    form?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(payload).toEqual({
      telegram_invite_url: 'https://t.me/piv',
      discord_invite_url: 'https://discord.gg/piv',
      discord_webhook_url: null,
    });
  });
});
