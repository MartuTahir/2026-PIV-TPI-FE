import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ConfirmDialogComponent } from './confirm-dialog.component';

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConfirmDialogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.componentRef.setInput('title', 'Suspender cuenta');
    fixture.componentRef.setInput('message', 'Se revocará el acceso.');
    fixture.componentRef.setInput('confirmLabel', 'Suspender');
    fixture.componentRef.setInput('cancelLabel', 'Cancelar');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  function button(label: string): HTMLElement | undefined {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(element => element.textContent?.trim() === label);
  }

  it('shows the question with a cancel and a confirm button', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent;

    expect(text).toContain('Se revocará el acceso.');
    expect(button('Cancelar')).toBeDefined();
    expect(button('Suspender')).toBeDefined();
  });

  it('emits the confirmation without closing by itself', () => {
    let confirmed = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);

    button('Suspender')?.dispatchEvent(new Event('click'));

    expect(confirmed).toBe(1);
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('closes when it is cancelled', () => {
    button('Cancelar')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Suspender cuenta');
  });
});
