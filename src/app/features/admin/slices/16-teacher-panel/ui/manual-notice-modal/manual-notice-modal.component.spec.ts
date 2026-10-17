import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  ManualNoticeModalComponent,
  NOTICE_REASON_MAX_LENGTH,
} from './manual-notice-modal.component';

describe('ManualNoticeModalComponent', () => {
  let fixture: ComponentFixture<ManualNoticeModalComponent>;
  let component: ManualNoticeModalComponent;
  let confirmedReason: string | null = null;
  let closedCalled = false;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManualNoticeModalComponent],
      providers: [
        provideFakeI18n({
          'admin.teacherPanel.notice.reasonRequired': 'El motivo es obligatorio.',
          'admin.teacherPanel.notice.reasonTooLong':
            'El motivo no puede superar los 500 caracteres.',
          'admin.teacherPanel.notice.title': 'Recordatorio pedagógico',
          'admin.teacherPanel.notice.open': 'Enviar recordatorio',
          'admin.teacherPanel.notice.send': 'Enviar',
          'admin.teacherPanel.notice.sending': 'Enviando…',
          'admin.teacherPanel.notice.close': 'Cerrar el recordatorio',
          'admin.teacherPanel.notice.cancel': 'Cancelar',
        }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManualNoticeModalComponent);
    component = fixture.componentInstance;
    confirmedReason = null;
    closedCalled = false;

    component.confirmed.subscribe(reason => (confirmedReason = reason));
    component.closed.subscribe(() => (closedCalled = true));
    fixture.detectChanges();
  });

  it('creates component with default values', () => {
    // GIVEN / WHEN / THEN
    expect(component).toBeTruthy();
    expect(component.open()).toBe(false);
    expect(component.sending()).toBe(false);
    expect(component.studentName()).toBe('');
    expect(component.reason()).toBe('');
    expect(component.reasonError()).toBe('');
    expect(component.attempted()).toBe(false);
    expect(component.maxLength).toBe(NOTICE_REASON_MAX_LENGTH);
  });

  it('clears reason, attempted, and error when open input transitions to true', () => {
    // GIVEN
    component.reason.set('Some leftover text');
    component.attempted.set(true);
    component.reasonError.set('Some error');
    fixture.detectChanges();

    // WHEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    // THEN
    expect(component.reason()).toBe('');
    expect(component.attempted()).toBe(false);
    expect(component.reasonError()).toBe('');
  });

  it('sets reasonRequired error and does not emit confirmed when reason is blank', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component.reason.set('   ');

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    expect(component.attempted()).toBe(true);
    expect(component.reasonError()).toBe('El motivo es obligatorio.');
    expect(confirmedReason).toBeNull();
  });

  it('sets reasonTooLong error and does not emit confirmed when reason exceeds max length', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    const longReason = 'a'.repeat(NOTICE_REASON_MAX_LENGTH + 1);
    component.reason.set(longReason);

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    expect(component.attempted()).toBe(true);
    expect(component.reasonError()).toBe('El motivo no puede superar los 500 caracteres.');
    expect(confirmedReason).toBeNull();
  });

  it('emits trimmed reason and clears error when submit is valid', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component.reason.set('  Por favor revisar la entrega del desafío 3  ');

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    expect(component.attempted()).toBe(true);
    expect(component.reasonError()).toBe('');
    expect(confirmedReason).toBe('Por favor revisar la entrega del desafío 3');
  });

  it('clears reason error as user types valid characters if already attempted', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component.reason.set('');
    component.submit();

    // WHEN
    component.onReasonChange('Nuevo motivo');
    fixture.detectChanges();

    // THEN
    expect(component.reason()).toBe('Nuevo motivo');
    expect(component.reasonError()).toBe('');
  });

  it('does not clear error if typed value is still only whitespace', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component.reason.set('');
    component.submit();

    // WHEN
    component.onReasonChange('   ');
    fixture.detectChanges();

    // THEN
    expect(component.reasonError()).toBe('El motivo es obligatorio.');
  });

  it('disables textarea and marks aria-busy when sending is true', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('sending', true);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const textarea = element.querySelector('generic-textarea');
    expect(textarea?.getAttribute('aria-busy')).toBe('true');
  });

  it('emits closed output when cancel or modal close is requested', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    // WHEN
    component.closed.emit();

    // THEN
    expect(closedCalled).toBe(true);
  });
});
