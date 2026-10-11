import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { ProfileIdentityComponent } from './profile-identity.component';

const BASE: MeResponse = {
  id: 'u-1',
  firstNames: 'Matías',
  lastNames: 'Peralta',
  email: 'matias.peralta@frc.utn.edu.ar',
  role: 'STUDENT',
  accountStatus: 'ACTIVE',
  mustChangePassword: false,
  firstLogin: false,
  guidedTourCompleted: true,
  emailVerified: true,
  legajo: '40510',
  createdAt: '2026-09-28T12:00:00Z',
};

describe('ProfileIdentityComponent', () => {
  let fixture: ComponentFixture<ProfileIdentityComponent>;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function render(me: Partial<MeResponse>): void {
    fixture.componentRef.setInput('me', { ...BASE, ...me });
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfileIdentityComponent],
      providers: [
        provideFakeI18n({
          'profile.identity.legajo': 'Legajo',
          'navbar.roles.STUDENT': 'Alumno',
          'navbar.roles.PROFESSOR': 'Profesor',
          'profile.photo.remove': 'Quitar foto',
        }),
      ],
    });
    fixture = TestBed.createComponent(ProfileIdentityComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('titles the page with the full name and shows the role', () => {
    render({});

    const heading = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(heading?.textContent?.trim()).toBe('Matías Peralta');
    expect(text()).toContain('Alumno');
  });

  it('always shows the legajo of a student, even when missing', () => {
    render({ legajo: undefined });

    expect(text()).toContain('Legajo');
    expect(text()).toContain('—');
  });

  it('hides the legajo of a professor who has none', () => {
    render({ role: 'PROFESSOR', legajo: undefined });

    expect(text()).toContain('Profesor');
    expect(text()).not.toContain('Legajo');
  });

  it('shows the photo and offers to remove it only when there is one', () => {
    const removeButton = (): HTMLButtonElement | undefined =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b =>
        b.textContent?.includes('Quitar foto'),
      );

    render({ avatarUrl: null });
    expect(removeButton()).toBeUndefined();

    render({ avatarUrl: 'https://cdn.test/me.png' });
    const img = (fixture.nativeElement as HTMLElement).querySelector('generic-avatar img');
    expect(img?.getAttribute('src')).toBe('https://cdn.test/me.png');

    let removed = 0;
    fixture.componentInstance.photoRemove.subscribe(() => removed++);
    removeButton()?.click();
    expect(removed).toBe(1);
  });

  it('announces a photo error', () => {
    fixture.componentRef.setInput('photoError', 'Elegí una imagen JPG, PNG o WebP.');
    render({});

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Elegí una imagen JPG, PNG o WebP.');
  });
});
