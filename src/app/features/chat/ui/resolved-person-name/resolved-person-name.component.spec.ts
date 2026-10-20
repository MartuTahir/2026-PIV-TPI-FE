import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { MiniProfile } from '../../../../core/models/mini-profile.model';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { ResolvedPersonNameComponent } from './resolved-person-name.component';

const USER_ID = '3f2b8c1e-4a6d-4e8f-9b1a-2c3d4e5f6a7b';

function card(firstNames: string, lastNames: string): MiniProfile {
  return { firstNames, lastNames } as MiniProfile;
}

describe('ResolvedPersonNameComponent', () => {
  let lookup: (id: string) => Observable<MiniProfile>;

  function render(fallback?: string): ComponentFixture<ResolvedPersonNameComponent> {
    TestBed.configureTestingModule({
      imports: [ResolvedPersonNameComponent],
      providers: [provideSpanishI18n(), { provide: MiniProfileService, useValue: { get: lookup } }],
    });
    const fixture = TestBed.createComponent(ResolvedPersonNameComponent);
    fixture.componentRef.setInput('userId', USER_ID);
    if (fallback !== undefined) fixture.componentRef.setInput('fallback', fallback);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<ResolvedPersonNameComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';

  it('shows the name read from the profile', () => {
    lookup = () => of(card('Ana', 'Paz'));

    expect(text(render('Estudiante 3f2b'))).toBe('Ana Paz');
  });

  it('keeps the name it was given when the profile cannot be read', () => {
    lookup = () => throwError(() => new Error('403'));

    expect(text(render('Estudiante 3f2b'))).toBe('Estudiante 3f2b');
  });

  it('shows a neutral label, not an empty name, when there is nothing else to show', () => {
    lookup = () => throwError(() => new Error('404'));

    expect(text(render())).toBe('Persona');
  });

  it('never prints a raw id when the profile cannot be read', () => {
    lookup = () => throwError(() => new Error('500'));

    expect(text(render(USER_ID))).toBe('Persona');
  });

  it('shows the given name while the profile is still loading', () => {
    const pending = new Subject<MiniProfile>();
    lookup = () => pending;
    const fixture = render('Estudiante 3f2b');

    expect(text(fixture)).toBe('Estudiante 3f2b');

    pending.next(card('Ana', 'Paz'));
    fixture.detectChanges();

    expect(text(fixture)).toBe('Ana Paz');
  });

  it('keeps the shown name when the profile has no real name', () => {
    lookup = () => of(card('', ''));

    expect(text(render('Estudiante 3f2b'))).toBe('Estudiante 3f2b');
  });
});
