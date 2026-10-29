import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import type { StudentBadges } from '../../data-access/badges/badges.models';
import { StudentBadgesComponent } from './student-badges.component';

const BADGES: StudentBadges = {
  earned: [
    {
      badgeId: 'b-1',
      code: 'GENERIC_STAR',
      name: 'Sin rasguños',
      description: '',
      type: 'CROSS_CUTTING',
      criterion: 'SECTION_NO_LIVES_LOST',
      grantedIn: '2026-10-12T15:00:00Z',
    },
  ],
  pending: [
    {
      badgeId: 'b-2',
      code: 'GENERIC_STAR',
      name: 'Experto',
      description: '',
      type: 'CROSS_CUTTING',
      criterion: 'MIN_XP',
      valueCriterion: 500,
    },
  ],
};

describe('StudentBadgesComponent («Mis insignias»)', () => {
  async function render(
    answer: () => Observable<StudentBadges> = () => of(BADGES),
    userId: string | null = 'student-1',
  ): Promise<{
    fixture: ComponentFixture<StudentBadgesComponent>;
    el: HTMLElement;
    getStudentBadges: ReturnType<typeof vi.fn>;
  }> {
    const getStudentBadges = vi.fn(answer);
    TestBed.configureTestingModule({
      providers: [
        provideSystemSettingsTesting(),
        provideSpanishI18n(),
        { provide: BadgesDataPort, useValue: { getStudentBadges } },
        {
          provide: AuthService,
          useValue: { currentUser: signal(userId ? { id: userId } : null) },
        },
      ],
    });
    const fixture = TestBed.createComponent(StudentBadgesComponent);
    fixture.componentRef.setInput('courseCohortId', 'course-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, getStudentBadges };
  }

  it('asks for the signed-in student’s badges of the course', async () => {
    const { getStudentBadges } = await render();
    expect(getStudentBadges).toHaveBeenCalledWith('course-1', 'student-1');
  });

  it('shows the earned ones with why and when, and the pending ones with what earns them', async () => {
    const { el } = await render();
    const text = el.textContent ?? '';
    expect(text).toContain('Insignias obtenidas (1)');
    expect(text).toContain('Sin rasguños');
    expect(text).toContain('Sección completada sin perder vidas · Obtenida el 12/10/2026');
    expect(text).toContain('Insignias pendientes (1)');
    expect(text).toContain('XP mínimo acumulado: 500');
  });

  it('says there are none yet when nothing was earned', async () => {
    const { el } = await render(() => of({ earned: [], pending: [] }));
    expect(el.textContent).toContain('Todavía no hay insignias obtenidas en este curso');
    expect(el.textContent).not.toContain('Insignias pendientes');
  });

  it('offers to retry when the badges cannot be read', async () => {
    let fail = true;
    const { fixture, el, getStudentBadges } = await render(() =>
      fail ? throwError(() => new Error('down')) : of(BADGES),
    );
    expect(el.textContent).toContain('No se pudieron cargar las insignias');

    fail = false;
    el.querySelector<HTMLElement>('generic-empty-state button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(getStudentBadges).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain('Sin rasguños');
  });

  it('asks for nothing without a signed-in student', async () => {
    const { getStudentBadges } = await render(undefined, null);
    expect(getStudentBadges).not.toHaveBeenCalled();
  });
});

// Register the locale used by the real regional formatter.
beforeEach(() => registerLocaleData(localeEsAr, 'es-AR'));
