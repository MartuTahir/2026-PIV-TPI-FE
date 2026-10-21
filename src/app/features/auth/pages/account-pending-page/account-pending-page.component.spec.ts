import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AccountPendingPageComponent } from './account-pending-page.component';

@Component({ standalone: true, template: '' })
class LoginRouteStub {}

describe('AccountPendingPageComponent logout confirmation', () => {
  let fixture: ComponentFixture<AccountPendingPageComponent>;
  let host: HTMLElement;
  let logoutCalls: number;

  beforeEach(() => {
    logoutCalls = 0;

    TestBed.configureTestingModule({
      imports: [AccountPendingPageComponent],
      providers: [
        provideRouter([{ path: 'login', component: LoginRouteStub }]),
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: { accountStatus: (): string => 'PENDING_EMAIL' },
        },
        {
          provide: AuthService,
          useValue: {
            logout: (): Observable<void> => {
              logoutCalls += 1;
              return of(undefined);
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(AccountPendingPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function findButton(text: string, root: ParentNode = host): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll('button')).find(
      button => button.textContent?.trim() === text,
    );
  }

  function clickButton(text: string): void {
    findButton(text)?.click();
    fixture.detectChanges();
  }

  it('asks for confirmation and keeps the session when cancelled', () => {
    clickButton('Cerrar sesión');

    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(logoutCalls).toBe(0);

    clickButton('Cancelar');

    expect(logoutCalls).toBe(0);
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('logs out only after the confirmation', () => {
    clickButton('Cerrar sesión');

    const dialog = host.querySelector('[role="alertdialog"]');
    if (!dialog) {
      throw new Error('confirmation dialog was not opened');
    }
    findButton('Cerrar sesión', dialog)?.click();
    fixture.detectChanges();

    expect(logoutCalls).toBe(1);
  });
});
