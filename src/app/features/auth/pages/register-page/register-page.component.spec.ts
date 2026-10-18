import { HttpResourceRef } from '@angular/common/http';
import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { TermsService } from '../../data-access/terms.service';
import { RegisterPageComponent } from './register-page.component';

/** `TermsAcceptanceComponent` has its own spec; here it only needs to render without a backend. */
function stubTermsService(): TermsService {
  const resource = {
    value: (): TermsOfServiceDocument | undefined => undefined,
    isLoading: (): boolean => true,
    error: (): unknown => undefined,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
  } as unknown as TermsService;
}

describe('RegisterPageComponent', () => {
  let fixture: ComponentFixture<RegisterPageComponent>;
  let host: HTMLElement;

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
        provideFakeI18n(),
        { provide: AuthService, useValue: {} },
        { provide: TermsService, useValue: stubTermsService() },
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
});
