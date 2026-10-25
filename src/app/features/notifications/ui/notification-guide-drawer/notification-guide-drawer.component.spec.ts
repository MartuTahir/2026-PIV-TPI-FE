import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NotificationGuideDrawerComponent } from './notification-guide-drawer.component';

describe('NotificationGuideDrawerComponent', () => {
  let fixture: ComponentFixture<NotificationGuideDrawerComponent>;
  let component: NotificationGuideDrawerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationGuideDrawerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationGuideDrawerComponent);
    component = fixture.componentInstance;
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('renders drawer with correct title and tab options when open is true', async () => {
    component.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().textContent).toContain('Guía de Notificaciones y Canales');
    expect(component.tabs().map(t => t.id)).toEqual(['telegram', 'discord', 'personal', 'alerts']);
  });

  it('switches active tab when onTabChange is triggered', async () => {
    component.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('telegram');
    expect(host().textContent).toContain('Creación del bot institucional');

    component.onTabChange('discord');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('discord');
    expect(host().textContent).toContain('Invitar el bot de la facultad');

    component.onTabChange('personal');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('personal');
    expect(host().textContent).toContain('Diferencia 1:N vs 1:1');

    component.onTabChange('alerts');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('alerts');
    expect(host().textContent).toContain('Alertas tempranas de inactividad');
  });

  it('closes drawer when open is updated to false', async () => {
    component.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    component.open.set(false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.open()).toBe(false);
  });

  it('emits closed output and sets open to false when handleClose is called', () => {
    component.open.set(true);
    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.handleClose();

    expect(component.open()).toBe(false);
    expect(closedEmitted).toBe(true);
  });
});
