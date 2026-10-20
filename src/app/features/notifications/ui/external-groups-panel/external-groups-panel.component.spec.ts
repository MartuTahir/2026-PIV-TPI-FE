import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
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
  status: 'ACTIVE',
};

const closedView: ExternalGroupView = {
  telegram_join_url: 'https://t.me/piv',
  discord_join_url: 'https://discord.gg/piv',
  telegram_ready: true,
  discord_ready: true,
  status: 'CLOSED',
  closed_at: '2026-10-19T20:00:00Z',
  closed_by: 'docente-1',
};

describe('ExternalGroupsPanelComponent', () => {
  let fixture: ComponentFixture<ExternalGroupsPanelComponent>;
  let component: ExternalGroupsPanelComponent;
  const view = signal<ExternalGroupView | undefined>(readyView);
  const bind: TelegramBindCodeResponse = {
    deep_link: 'https://t.me/bot?start=abc',
    expires_at: '2026-10-08T12:00:00Z',
  };
  let reloadSpy: jasmine.Spy;
  let closeCampaignSpy: jasmine.Spy;
  let toastSpy: {
    show: jasmine.Spy;
    success: jasmine.Spy;
    error: jasmine.Spy;
  };

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function create(canConfigure: boolean): Promise<void> {
    fixture = TestBed.createComponent(ExternalGroupsPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('canConfigure', canConfigure);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    view.set(readyView);
    reloadSpy = jasmine.createSpy('reload');
    closeCampaignSpy = jasmine.createSpy('closeCampaign').and.returnValue(of(closedView));
    toastSpy = {
      show: jasmine.createSpy('show'),
      success: jasmine.createSpy('success'),
      error: jasmine.createSpy('error'),
    };

    await TestBed.configureTestingModule({
      imports: [ExternalGroupsPanelComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: toastSpy },
        {
          provide: ExternalGroupsService,
          useValue: {
            watch: (): {
              value: typeof view;
              isLoading: () => boolean;
              error: () => undefined;
              reload: jasmine.Spy;
            } => ({
              value: view,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: reloadSpy,
            }),
            save: (): Observable<ExternalGroupView> => of(readyView),
            createBindCode: (): Observable<TelegramBindCodeResponse> => of(bind),
            closeCampaign: closeCampaignSpy,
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

  it('sends the six docente fields when the form is saved', async () => {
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
      telegram_thread_id: null,
      discord_invite_url: 'https://discord.gg/piv',
      discord_webhook_url: null,
      discord_thread_id: null,
      discord_thread_name: null,
    });
  });

  it('renders ACTIVE badge when campaign is active and CLOSED badge when closed', async () => {
    view.set(readyView);
    await create(true);

    expect(host().textContent).toContain('Campaña activa');
    expect(host().textContent).not.toContain('Campaña cerrada');

    view.set(closedView);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().textContent).toContain('Campaña cerrada');
    expect(host().textContent).toContain(
      'La campaña de notificaciones de este curso ha sido cerrada',
    );
  });

  it('shows close campaign button only when docente can configure, campaign is active, and channels exist', async () => {
    view.set(readyView);
    await create(false);
    expect(host().textContent).not.toContain('Cerrar campaña');

    await create(true);
    expect(host().textContent).toContain('Cerrar campaña');

    view.set(closedView);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host().textContent).not.toContain('Cerrar campaña');

    view.set({ ...readyView, telegram_ready: false, discord_ready: false });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host().textContent).not.toContain('Cerrar campaña');
  });

  it('opens confirmation modal when clicking close campaign button', async () => {
    await create(true);

    const closeBtn = [...host().querySelectorAll('generic-button')].find(element =>
      element.textContent?.includes('Cerrar campaña'),
    );
    expect(closeBtn).toBeDefined();
    closeBtn?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.confirmCloseOpen()).toBe(true);
    const modal = host().querySelector('generic-confirm-modal');
    expect(modal).not.toBeNull();
    expect(host().textContent).toContain('¿Cerrar campaña de notificaciones?');
  });

  it('calls closeCampaign on confirmation, reloads resource and shows success toast', async () => {
    await create(true);

    component.confirmCloseOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    component.onConfirmCloseCampaign();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(closeCampaignSpy).toHaveBeenCalledWith('course-1');
    expect(reloadSpy).toHaveBeenCalled();
    expect(toastSpy.show).toHaveBeenCalledWith(
      'success',
      'Campaña de notificaciones cerrada con éxito.',
    );
    expect(component.confirmCloseOpen()).toBe(false);
  });
});
