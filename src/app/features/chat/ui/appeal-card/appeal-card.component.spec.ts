import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { AppealQueueItem } from '../../data-access/appeals.models';
import { AppealCardComponent } from './appeal-card.component';

describe('AppealCardComponent', () => {
  let fixture: ComponentFixture<AppealCardComponent>;
  let component: AppealCardComponent;

  const mockAppeal: AppealQueueItem = {
    appealId: 'app-1',
    messageId: 'msg-1',
    studentId: 'stu-1',
    studentName: 'Lucas Rojo',
    studentLegajo: '112345',
    blockedContent: 'No entiendo una goma este algoritmo',
    detectedCategory: 'OFFENSIVE_LANGUAGE',
    severity: 'MEDIUM',
    appealReason: 'Usé goma como sinónimo de dificultad, no insulté a nadie.',
    previousMessage: 'Chicos alguien pudo con el punto 3?',
    nextMessage: 'Yo estoy trabado en lo mismo',
    status: 'PENDING',
    createdAt: '2026-10-09T18:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppealCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AppealCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('appeal', mockAppeal);
    fixture.detectChanges();
  });

  it('renders student name, legajo and blocked message content', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Lucas Rojo');
    expect(compiled.textContent).toContain('112345');
    expect(compiled.textContent).toContain('No entiendo una goma este algoritmo');
    expect(compiled.textContent).toContain('Usé goma como sinónimo de dificultad');
  });

  it('computes student initials correctly', () => {
    expect(component.studentInitials()).toBe('LR');
  });

  it('computes severity tone and label for MEDIUM severity', () => {
    expect(component.severityTone()).toBe('gold');
    expect(component.severityLabel()).toBe('Severidad Media');
  });

  it('computes severity tone as danger for HIGH severity', () => {
    fixture.componentRef.setInput('appeal', { ...mockAppeal, severity: 'HIGH' });
    fixture.detectChanges();

    expect(component.severityTone()).toBe('danger');
    expect(component.severityLabel()).toBe('Severidad Alta');
  });

  it('toggles adjacent context visor when button is clicked', () => {
    expect(component.isContextExpanded()).toBe(false);

    const root = fixture.nativeElement as HTMLElement;
    let visor: HTMLElement | null = root.querySelector('#context-visor-app-1');
    expect(visor).toBeNull();

    component.toggleContext();
    fixture.detectChanges();

    expect(component.isContextExpanded()).toBe(true);
    visor = root.querySelector('#context-visor-app-1');
    expect(visor).not.toBeNull();
    expect(visor?.textContent).toContain('Chicos alguien pudo con el punto 3?');
    expect(visor?.textContent).toContain('Yo estoy trabado en lo mismo');
  });

  it('emits accept output when onAccept is called', () => {
    let emittedItem: AppealQueueItem | undefined;
    component.accept.subscribe(item => {
      emittedItem = item;
    });

    component.onAccept();
    expect(emittedItem).toEqual(mockAppeal);
  });

  it('emits reject output when onReject is called', () => {
    let emittedItem: AppealQueueItem | undefined;
    component.reject.subscribe(item => {
      emittedItem = item;
    });

    component.onReject();
    expect(emittedItem).toEqual(mockAppeal);
  });
});
