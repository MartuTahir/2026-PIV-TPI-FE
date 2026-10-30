import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ReasonAnswer, ReasonDialogComponent } from './reason-dialog.component';

describe('ReasonDialogComponent', () => {
  let fixture: ComponentFixture<ReasonDialogComponent>;
  let dialog: ReasonDialogComponent;

  function render(askException: boolean): ReasonAnswer[] {
    TestBed.configureTestingModule({
      imports: [ReasonDialogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ReasonDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('heading', '¿Activar la versión 2?');
    fixture.componentRef.setInput('message', 'Pasa a decidir.');
    fixture.componentRef.setInput('confirmLabel', 'Activar');
    fixture.componentRef.setInput('askException', askException);
    fixture.detectChanges();
    const answers: ReasonAnswer[] = [];
    dialog.confirmed.subscribe(answer => answers.push(answer));
    return answers;
  }

  afterEach(() => fixture?.destroy());

  it('confirm_needsAReason', () => {
    const answers = render(false);

    dialog.confirm();
    expect(answers).toEqual([]);
    expect(dialog.reasonError()).toContain('Escribí el motivo');

    dialog.reason.set('  ajuste  ');
    dialog.confirm();
    expect(answers).toEqual([{ reason: 'ajuste', exceptionReason: null }]);
  });

  it('confirm_needsTheExceptionWhenTheExamFails', () => {
    const answers = render(true);
    dialog.reason.set('ajuste');

    dialog.confirm();
    expect(answers).toEqual([]);
    expect(dialog.exceptionError()).toContain('aunque no apruebe el examen');

    dialog.exception.set('el golden todavía no cubre el caso nuevo');
    dialog.confirm();
    expect(answers).toEqual([
      { reason: 'ajuste', exceptionReason: 'el golden todavía no cubre el caso nuevo' },
    ]);
  });

  it('close_isIgnoredWhileBusy', () => {
    render(false);
    let cancelled = 0;
    dialog.cancelled.subscribe(() => cancelled++);

    fixture.componentRef.setInput('busy', true);
    dialog.close();
    fixture.componentRef.setInput('busy', false);
    dialog.close();

    expect(cancelled).toBe(1);
  });
});
