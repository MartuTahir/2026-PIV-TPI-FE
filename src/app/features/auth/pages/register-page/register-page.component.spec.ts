import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { RegisterPageComponent } from './register-page.component';

describe('RegisterPageComponent', () => {
  let fixture: ComponentFixture<RegisterPageComponent>;
  let host: HTMLElement;

  /** `autocomplete` of every text field of the visible form, keyed by its label. */
  function autocompleteByLabel(): Record<string, string | null> {
    const fields: Record<string, string | null> = {};
    for (const label of host.querySelectorAll<HTMLLabelElement>('generic-input label')) {
      const input = host.querySelector<HTMLInputElement>(`[id="${label.htmlFor}"]`);
      fields[label.textContent?.trim() ?? ''] = input?.getAttribute('autocomplete') ?? null;
    }
    return fields;
  }

  function openTab(name: string): void {
    const tab = Array.from(host.querySelectorAll<HTMLButtonElement>('.tab')).find(
      button => button.textContent?.trim() === name,
    );
    tab?.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RegisterPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { terms: (): Observable<null> => of(null) } },
      ],
    });
    fixture = TestBed.createComponent(RegisterPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('identifies name, email and new password in the student form', () => {
    expect(autocompleteByLabel()).toEqual({
      Nombres: 'given-name',
      Apellidos: 'family-name',
      Legajo: null,
      'Código de invitación': null,
      Email: 'email',
      Contraseña: 'new-password',
    });
  });

  it.each(['Profesor', 'Gestor'])('identifies name, email and new password in the %s form', tab => {
    openTab(tab);

    expect(autocompleteByLabel()).toEqual({
      Nombres: 'given-name',
      Apellidos: 'family-name',
      'Email institucional': 'email',
      Contraseña: 'new-password',
    });
  });
});
