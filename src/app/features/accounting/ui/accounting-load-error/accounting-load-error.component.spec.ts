import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { AccountingLoadError } from '../../data-access/accounting-error';
import { AccountingLoadErrorComponent } from './accounting-load-error.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('AccountingLoadErrorComponent', () => {
  let fixture: ComponentFixture<AccountingLoadErrorComponent>;
  let host: HTMLElement;

  const show = (error: AccountingLoadError): void => {
    fixture.componentRef.setInput('error', error);
    fixture.detectChanges();
  };
  const retryButton = (): HTMLElement | undefined =>
    Array.from(host.querySelectorAll<HTMLElement>('generic-button')).find(b =>
      b.textContent?.includes('Reintentar'),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(AccountingLoadErrorComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('explains a missing account and offers a retry', () => {
    show({ kind: 'no-account', status: 404, code: 'ACCOUNT_NOT_FOUND' });

    expect(host.textContent).toContain('Todavía no tenés cuenta en este curso');
    expect(retryButton()).toBeDefined();
  });

  it('explains a forbidden read without a useless retry', () => {
    show({ kind: 'forbidden', status: 403 });

    expect(host.textContent).toContain('solo para los alumnos del curso');
    expect(retryButton()).toBeUndefined();
  });

  it('explains an unavailable service', () => {
    show({ kind: 'unavailable', status: 503 });

    expect(host.textContent).toContain('El servicio no está disponible');
  });

  it('shows the request id when the backend sent one', () => {
    show({ kind: 'unavailable', status: 503, requestId: 'req-42' });

    expect(host.querySelector('.reference')?.textContent).toContain('req-42');
  });

  it('shows no reference line without a request id', () => {
    show({ kind: 'unknown', status: 500 });

    expect(host.querySelector('.reference')).toBeNull();
  });

  it('emits retry when the student retries', () => {
    const retried: unknown[] = [];
    fixture.componentInstance.retry.subscribe(() => retried.push(true));
    show({ kind: 'unavailable', status: 503 });

    retryButton()?.click();

    expect(retried.length).toBe(1);
  });
});
