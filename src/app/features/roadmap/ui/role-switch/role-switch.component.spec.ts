import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import { provideSessionRole } from '../../data-access/session/roadmap-role.testing';
import { RoleSwitchComponent } from './role-switch.component';

describe('RoleSwitchComponent', () => {
  function setup(role: 'student' | 'teacher'): ComponentFixture<RoleSwitchComponent> {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([{ path: '**', children: [] }]),
        provideSessionRole(role),
      ],
    });
    const fixture = TestBed.createComponent(RoleSwitchComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('lets a teacher switch to the student view and back', async () => {
    const fixture = setup('teacher');
    const buttons = (): HTMLElement[] => [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ];
    expect(buttons().map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);

    buttons()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(RoadmapRoleService).role()).toBe('STUDENT');
    expect(TestBed.inject(Router).url).toBe('/roadmap/student');
    expect(buttons().map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  });

  it('shows no buttons to a student session', () => {
    const fixture = setup('student');
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).toHaveLength(0);
  });
});
