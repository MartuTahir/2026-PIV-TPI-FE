import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { RegisterPageComponent } from './register-page.component';

describe('RegisterPageComponent', () => {
  let fixture: ComponentFixture<RegisterPageComponent>;
  let host: HTMLElement;
  const register = vi.fn(() => of({}));

  function visibleInputs(): HTMLInputElement[] {
    return Array.from(host.querySelectorAll<HTMLInputElement>('generic-input input'));
  }

  function autocompleteTokens(): string[] {
    return visibleInputs()
      .map(input => input.getAttribute('autocomplete'))
      .filter((token): token is string => token !== null)
      .sort();
  }

  function openTab(tab: 'student' | 'professor' | 'gestor'): void {
    fixture.componentInstance.setTab(tab);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RegisterPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AuthService,
          useValue: {
            terms: (): Observable<{ version: string }> => of({ version: '1' }),
            registerStudent: register,
            registerProfessor: register,
            registerGestor: register,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RegisterPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('identifies name, email and new password in the student form', () => {
    expect(autocompleteTokens()).toEqual(['email', 'family-name', 'given-name', 'new-password']);
    expect(visibleInputs().filter(input => !input.hasAttribute('autocomplete'))).toHaveLength(2);
  });

  it.each(['professor', 'gestor'] as const)(
    'identifies name, email and new password in the %s form',
    tab => {
      openTab(tab);

      expect(autocompleteTokens()).toEqual(['email', 'family-name', 'given-name', 'new-password']);
      expect(visibleInputs().every(input => input.hasAttribute('autocomplete'))).toBe(true);
    },
  );

  it('switches role and clears the error when the tabs emit a change', () => {
    const state = fixture.componentInstance as unknown as {
      errorMessage: WritableSignal<string | null>;
      tab: WritableSignal<string>;
    };
    state.errorMessage.set('previous error');

    fixture.componentInstance.onTabChange({ id: 'professor', label: 'Profesor' });
    fixture.detectChanges();

    expect(state.tab()).toBe('professor');
    expect(state.errorMessage()).toBeNull();
  });
  it('validates password length after trimming outer spaces', () => {
    register.mockClear();
    const component = fixture.componentInstance as unknown as {
      studentForm: { patchValue(value: object): void };
    };
    component.studentForm.patchValue({
      firstNames: 'Ana',
      lastNames: 'Paz',
      email: 'ana@example.edu',
      legajo: '12345',
      invitationCode: 'invite',
      password: '  Secret123!  ',
      acceptTerms: true,
    });
    fixture.componentInstance.submit();
    expect(register).not.toHaveBeenCalled();
  });

  it.each(['student', 'professor', 'gestor'] as const)(
    'trims outer password spaces for %s registration',
    tab => {
      register.mockClear();
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      openTab(tab);
      const component = fixture.componentInstance as unknown as {
        studentForm: { patchValue(value: object): void };
        professorForm: { patchValue(value: object): void };
        gestorForm: { patchValue(value: object): void };
      };
      component[`${tab}Form`].patchValue({
        firstNames: 'Ana',
        lastNames: 'Paz',
        email: 'ana@example.edu',
        legajo: '12345',
        invitationCode: 'invite',
        password: '  Secret12345!  ',
        acceptTerms: true,
      });
      fixture.componentInstance.submit();
      expect(register).toHaveBeenCalledWith(expect.objectContaining({ password: 'Secret12345!' }));
    },
  );
});
