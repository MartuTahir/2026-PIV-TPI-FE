import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { PublicProfile } from '../../../../core/models/auth.model';
import { ProfileService } from '../../data-access/profile.service';
import { PublicProfilePageComponent } from './public-profile-page.component';

/**
 * GET /users/profile/{id} scopes email/legajo/accountStatus to the caller's
 * role server-side (Task #3485): PROFESSOR/GESTOR get the public shape,
 * ADMIN additionally gets the three extra fields as non-null. This page
 * has no role logic of its own — it renders whatever the backend sent —
 * so what is under test is that BOTH shapes render correctly.
 */
describe('PublicProfilePageComponent', () => {
  let fixture: ComponentFixture<PublicProfilePageComponent>;
  let compiled: HTMLElement;

  const publicProfile: PublicProfile = {
    id: 'u-1',
    firstNames: 'Ana',
    lastNames: 'Perez',
    githubUsername: 'anap',
    avatarRef: null,
    email: null,
    legajo: null,
    accountStatus: null,
  };

  const adminViewOfProfile: PublicProfile = {
    id: 'u-2',
    firstNames: 'Beto',
    lastNames: 'Quiroga',
    githubUsername: 'betoq',
    avatarRef: null,
    email: 'beto@frc.utn.edu.ar',
    legajo: '12345',
    accountStatus: 'ACTIVE',
  };

  function setUp(profile: PublicProfile): void {
    class ProfileServiceStub {
      getPublicProfile(_id: string): Observable<PublicProfile> {
        return of(profile);
      }
    }

    TestBed.configureTestingModule({
      imports: [PublicProfilePageComponent],
      providers: [{ provide: ProfileService, useClass: ProfileServiceStub }],
    });

    fixture = TestBed.createComponent(PublicProfilePageComponent);
    fixture.componentRef.setInput('id', profile.id);
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  }

  it('shows only the public fields for a PROFESSOR/GESTOR caller', () => {
    setUp(publicProfile);

    expect(compiled.textContent).toContain('Ana');
    expect(compiled.textContent).toContain('Perez');
    expect(compiled.textContent).toContain('perfil público');
    expect(compiled.querySelector('.admin-fields')).toBeFalsy();
  });

  it('adds email, legajo and accountStatus for an ADMIN caller', () => {
    setUp(adminViewOfProfile);

    expect(compiled.textContent).toContain('beto@frc.utn.edu.ar');
    expect(compiled.textContent).toContain('12345');
    expect(compiled.textContent).toContain('ACTIVE');
    expect(compiled.querySelector('.hint')).toBeFalsy();
  });
});
