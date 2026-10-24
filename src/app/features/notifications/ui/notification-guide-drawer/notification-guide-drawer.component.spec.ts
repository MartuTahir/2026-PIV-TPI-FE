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

  it('shows the student steps and hides the course-bot setup', async () => {
    component.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().textContent).toContain('Guía de notificaciones');
    expect(host().textContent).toContain('Estás viendo lo que te toca como alumno');
    expect(component.tabs().map(tab => tab.id)).toEqual(['join', 'personal']);
    expect(component.activeTab()).toBe('join');
    expect(host().textContent).toContain('Mirá tus invitaciones');
    expect(host().textContent).not.toContain('1:1');
    expect(host().textContent).not.toContain('1:N');
    expect(host().textContent?.toLowerCase()).not.toContain('webhook');

    component.onTabChange('personal');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('personal');
    expect(host().textContent).toContain('Esto es un chat privado');
  });

  it('shows the professor how to set up the course bots', async () => {
    fixture.componentRef.setInput('forProfessor', true);
    component.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host().textContent).toContain('Estás viendo lo que te toca como docente');
    expect(component.tabs().map(tab => tab.id)).toEqual([
      'telegram',
      'discord',
      'personal',
      'alerts',
    ]);
    expect(component.activeTab()).toBe('telegram');
    expect(host().textContent).toContain('Agregá el bot de la facultad');

    component.onTabChange('discord');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('discord');
    expect(host().textContent).toContain('Invitá el bot');

    component.onTabChange('alerts');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.activeTab()).toBe('alerts');
    expect(host().textContent).toContain('Avisos si el curso se enfría');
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
