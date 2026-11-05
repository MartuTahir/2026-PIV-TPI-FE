import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortStreakSettings } from '../../data-access/course-streaks.models';
import { CourseStreaksService } from '../../data-access/course-streaks.service';
import { streakSettingsFixture } from '../../data-access/course-streaks.testing';
import { CohortStreakSettingsEditorComponent } from '../../ui/cohort-streak-settings-editor/cohort-streak-settings-editor.component';
import { CohortStreakSettingsPanelComponent } from './cohort-streak-settings-panel.component';

const es = spanishI18n();

describe('CohortStreakSettingsPanelComponent', () => {
  let fixture: ComponentFixture<CohortStreakSettingsPanelComponent>;
  let component: CohortStreakSettingsPanelComponent;
  let facade: CohortContextFacade;
  let streakValue: ReturnType<typeof signal<CohortStreakSettings | undefined>>;
  let streakError: ReturnType<typeof signal<unknown>>;
  let saveStreaks: ReturnType<typeof vi.fn>;
  let streakReload: ReturnType<typeof vi.fn>;
  let requestedIds: (string | undefined)[];
  let mayConfigure: ReturnType<typeof signal<boolean>>;

  const cohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-04-01',
    endDate: '2026-07-31',
    professorRole: 'PROFESSOR',
    settings: { displayName: 'Comisión 1' },
  };

  function withMembership(canWrite: boolean): void {
    facade.setMembership({
      courseCohortId: cohort.id,
      role: canWrite ? 'PROFESSOR' : 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite,
    });
  }

  function editor(): CohortStreakSettingsEditorComponent | null {
    return (
      (fixture.debugElement.query(By.directive(CohortStreakSettingsEditorComponent))
        ?.componentInstance as CohortStreakSettingsEditorComponent | undefined) ?? null
    );
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(async () => {
    streakValue = signal<CohortStreakSettings | undefined>(streakSettingsFixture());
    streakError = signal<unknown>(null);
    streakReload = vi.fn();
    saveStreaks = vi.fn(() => of(streakSettingsFixture()));
    requestedIds = [];
    mayConfigure = signal(true);
    await TestBed.configureTestingModule({
      imports: [CohortStreakSettingsPanelComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'configureCohortParameters' && mayConfigure(),
          },
        },
        {
          provide: CourseStreaksService,
          useValue: {
            settingsResource: (cohortId: () => string | undefined): object => {
              requestedIds.push(cohortId());
              return {
                hasValue: (): boolean => !streakError() && !!streakValue(),
                value: (): CohortStreakSettings | undefined => {
                  if (streakError()) throw new Error('Resource error');
                  return streakValue();
                },
                error: streakError,
                isLoading: (): boolean => false,
                reload: streakReload,
              };
            },
            saveSettings: saveStreaks,
          },
        },
        CohortContextFacade,
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(cohort);
    withMembership(true);

    fixture = TestBed.createComponent(CohortStreakSettingsPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reads the streak settings of the current cohort and shows the editable editor', () => {
    expect(requestedIds).toEqual(['cohort-1']);
    expect(editor()).not.toBeNull();
    expect(editor()!.readOnly()).toBe(false);
    expect(editor()!.settings()).toEqual(streakSettingsFixture());
    expect(component.dirty()).toBe(false);
  });

  it('saves the complete streak configuration and reports it', () => {
    const settings = streakSettingsFixture();
    settings.dailyGoal.enabled = true;
    saveStreaks.mockReturnValueOnce(of(settings));

    editor()!.updateEnabled('dailyGoal', true);
    expect(component.dirty()).toBe(true);
    editor()!.submit();
    fixture.detectChanges();

    expect(saveStreaks).toHaveBeenCalledWith('cohort-1', settings);
    expect(component.settings()).toEqual(settings);
    expect(editor()!.dirty()).toBe(false);
    expect(component.dirty()).toBe(false);
    expect(text()).toContain(es.t('courses.streaks.settings.saved'));
  });

  it('reflects the complete settings returned by the server after a successful save', () => {
    const savedSettings = { ...streakSettingsFixture(), timezone: 'UTC' };
    saveStreaks.mockReturnValueOnce(of(savedSettings));

    editor()!.updateEnabled('dailyGoal', true);
    editor()!.submit();
    fixture.detectChanges();

    expect(component.settings()).toEqual(savedSettings);
    expect(editor()!.draft().timezone).toBe('UTC');
    expect(component.saved()).toBe(true);
  });

  it('clears the saved status as soon as the draft changes again', () => {
    editor()!.updateEnabled('dailyGoal', true);
    editor()!.submit();
    fixture.detectChanges();
    expect(component.saved()).toBe(true);

    editor()!.updateEnabled('dailyGoal', false);
    fixture.detectChanges();

    expect(component.saved()).toBe(false);
    expect(text()).not.toContain(es.t('courses.streaks.settings.saved'));
  });

  it('retains the draft after a failed save and maps 400, 403 and 404 safely', () => {
    const settings = streakSettingsFixture();
    for (const status of [400, 403, 404]) {
      saveStreaks.mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status, error: { detail: 'Private backend detail' } }),
        ),
      );
      component.save(settings);
      expect(component.saving()).toBe(false);
      expect(component.mutationError()).toBe(
        es.t(
          `courses.streaks.errors.${status === 400 ? 'invalid' : status === 403 ? 'forbidden' : 'notFound'}`,
        ),
      );
      expect(component.mutationError()).not.toContain('Private backend detail');
    }
    expect(component.settings()).toEqual(settings);
  });

  it('shows a failed load without reading an errored resource and offers a retry only when it helps', () => {
    streakError.set(new HttpErrorResponse({ status: 404 }));
    expect(() => fixture.detectChanges()).not.toThrow();

    expect(component.settings()).toBeUndefined();
    expect(editor()).toBeNull();
    expect(text()).toContain(es.t('courses.streaks.errors.notFound'));
    expect(component.retryAllowed()).toBe(false);

    streakError.set(new HttpErrorResponse({ status: 503 }));
    expect(component.retryAllowed()).toBe(true);
  });

  it('does not read the settings without permission to configure streaks', () => {
    mayConfigure.set(false);
    fixture = TestBed.createComponent(CohortStreakSettingsPanelComponent);
    fixture.detectChanges();

    expect(requestedIds.at(-1)).toBeUndefined();
  });

  it('shows the settings read-only to a professor without write access and explains why', () => {
    withMembership(false);
    fixture.detectChanges();

    expect(editor()!.readOnly()).toBe(true);
    expect(text()).toContain(es.t('courses.settings.readOnlyAccess'));
  });

  it('blocks writes for archived cohorts, read-only teachers, missing permission and invalid payloads', () => {
    const settings = streakSettingsFixture();
    facade.setCohort({ ...cohort, status: 'ARCHIVED' });
    component.save(settings);
    facade.setCohort(cohort);
    withMembership(false);
    component.save(settings);
    withMembership(true);
    mayConfigure.set(false);
    component.save(settings);
    mayConfigure.set(true);
    settings.dailyGoal.targetChallenges = 0;
    component.save(settings);

    expect(saveStreaks).not.toHaveBeenCalled();
  });

  it('prevents duplicate saves and does not count a pending save as unsaved changes', () => {
    const pending = new Subject<CohortStreakSettings>();
    saveStreaks.mockReturnValueOnce(pending);

    editor()!.updateEnabled('dailyGoal', true);
    component.save(streakSettingsFixture());
    fixture.detectChanges();
    component.save(streakSettingsFixture());

    expect(saveStreaks).toHaveBeenCalledTimes(1);
    expect(editor()!.saving()).toBe(true);
    expect(component.dirty()).toBe(false);

    pending.next(streakSettingsFixture());
    pending.complete();
    expect(component.saving()).toBe(false);
  });

  it('cancels a pending save when the panel is destroyed', () => {
    const pending = new Subject<CohortStreakSettings>();
    saveStreaks.mockReturnValueOnce(pending);

    component.save(streakSettingsFixture());
    expect(pending.observed).toBe(true);
    fixture.destroy();

    expect(pending.observed).toBe(false);
    pending.next({ ...streakSettingsFixture(), timezone: 'UTC' });
    expect(component.saved()).toBe(false);
    expect(component.saving()).toBe(false);
  });

  it('ignores the answer of a save that belongs to a cohort left behind', () => {
    const pending = new Subject<CohortStreakSettings>();
    saveStreaks.mockReturnValueOnce(pending);

    component.save(streakSettingsFixture());
    facade.setCohort({ ...cohort, id: 'cohort-2' });
    pending.next({ ...streakSettingsFixture(), timezone: 'UTC' });
    pending.complete();

    expect(component.saved()).toBe(false);
  });
});
