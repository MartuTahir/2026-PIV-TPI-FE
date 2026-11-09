import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { GenericDisclosure } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import {
  CohortParametersConfiguration,
  CohortParametersPatchRequest,
} from '../../data-access/cohort-parameters.models';
import { CourseStreaksService } from '../../data-access/course-streaks.service';
import { CohortStreakSettings } from '../../data-access/course-streaks.models';
import { streakSettingsFixture } from '../../data-access/course-streaks.testing';
import { CohortStreakSettingsEditorComponent } from '../../ui/cohort-streak-settings-editor/cohort-streak-settings-editor.component';
import { CoursesService } from '../../data-access/courses.service';
import { CohortParametersEditorComponent } from '../../ui/cohort-parameters-editor/cohort-parameters-editor.component';
import { CohortParametersPageComponent } from './cohort-parameters-page.component';

const es = spanishI18n();

class CoursesServiceStub {
  readonly reload = vi.fn<() => void>();
  readonly value = signal<CohortParametersConfiguration | undefined>(undefined);
  readonly error = signal<unknown>(null);
  readonly loading = signal(false);
  readonly requestedIds: (string | null | undefined)[] = [];
  getCohortParametersResource = vi.fn(
    (
      cohortId: () => string | null | undefined,
    ): HttpResourceRef<CohortParametersConfiguration | undefined> => {
      this.requestedIds.push(cohortId());
      // Like httpResource: value() throws while the resource is in an error state.
      return {
        value: () => {
          if (this.error()) throw new Error('Resource is currently in an error state');
          return this.value();
        },
        hasValue: () => !this.error() && this.value() !== undefined,
        isLoading: this.loading,
        error: this.error,
        reload: this.reload,
      } as unknown as HttpResourceRef<CohortParametersConfiguration | undefined>;
    },
  );
  patchCohortParameters =
    vi.fn<
      (
        id: string,
        revision: number,
        payload: CohortParametersPatchRequest,
      ) => Observable<CohortParametersConfiguration>
    >();
  restoreCohortParameter =
    vi.fn<
      (id: string, key: string, revision: number) => Observable<CohortParametersConfiguration>
    >();
}

describe('CohortParametersPageComponent', () => {
  let fixture: ComponentFixture<CohortParametersPageComponent>;
  let component: CohortParametersPageComponent;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let streakValue: ReturnType<typeof signal<CohortStreakSettings | undefined>>;
  let streakError: ReturnType<typeof signal<unknown>>;
  let saveStreaks: ReturnType<typeof vi.fn>;
  let streakReload: ReturnType<typeof vi.fn>;
  let user: ReturnType<typeof signal<{ role: string }>>;
  let mayConfigure: ReturnType<typeof signal<boolean>>;
  let successToast: ReturnType<typeof vi.fn>;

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

  const saved: CohortParametersConfiguration = {
    courseCohortId: 'cohort-1',
    revision: 4,
    parameters: {
      'PAR-03': {
        value: { optional: 80, mandatory: 120 },
        globalVersion: 1,
        mode: 'OVERRIDDEN',
        overridden: true,
        basedOnGlobalVersion: 1,
        updatedBy: 'teacher',
        updatedAt: '2026-10-18T10:00:00Z',
      },
    },
  };

  const payload: CohortParametersPatchRequest = {
    parameters: { 'PAR-03': { optional: 80, mandatory: 120 } },
  };

  function withMembership(canWrite: boolean): void {
    facade.setMembership({
      courseCohortId: cohort.id,
      role: canWrite ? 'PROFESSOR' : 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite,
    });
  }

  function editor(): CohortParametersEditorComponent | null {
    return (
      (fixture.debugElement.query(By.directive(CohortParametersEditorComponent))
        ?.componentInstance as CohortParametersEditorComponent | undefined) ?? null
    );
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function failSaveWith(status: number): void {
    service.patchCohortParameters.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status })),
    );
    component.saveParameters(payload);
  }

  beforeEach(async () => {
    service = new CoursesServiceStub();
    streakValue = signal<CohortStreakSettings | undefined>(streakSettingsFixture());
    streakError = signal<unknown>(null);
    streakReload = vi.fn();
    saveStreaks = vi.fn(() => of(streakSettingsFixture()));
    user = signal({ role: 'PROFESSOR' });
    mayConfigure = signal(true);
    successToast = vi.fn();
    await TestBed.configureTestingModule({
      imports: [CohortParametersPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AuthService, useValue: { currentUser: user } },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string) =>
              capability === 'administerCohortStreaks'
                ? user().role === 'ADMIN'
                : mayConfigure() || user().role === 'ADMIN',
          },
        },
        {
          provide: CourseStreaksService,
          useValue: {
            settingsResource: () => ({
              hasValue: () => !streakError() && !!streakValue(),
              value: () => {
                if (streakError()) throw new Error('Resource error');
                return streakValue();
              },
              error: streakError,
              isLoading: () => false,
              reload: streakReload,
            }),
            saveSettings: saveStreaks,
          },
        },
        CohortContextFacade,
        { provide: ToastService, useValue: { success: successToast } },
        { provide: CoursesService, useValue: service },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(cohort);
    withMembership(true);
    service.value.set({ courseCohortId: 'cohort-1', revision: 3, parameters: {} });

    fixture = TestBed.createComponent(CohortParametersPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reads the parameters of the current cohort and shows the editable editor', () => {
    expect(service.requestedIds).toEqual(['cohort-1']);
    expect(editor()).not.toBeNull();
    expect(editor()!.readOnly()).toBe(false);
    expect(editor()!.configuration()?.revision).toBe(3);
    expect(text()).toContain('Consultá y modificá los parámetros del curso.');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.parameters-page > generic-callout'),
    ).toBeNull();
<<<<<<< HEAD
=======
    // The streaks moved to their own section of the settings screen.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-cohort-streak-settings-editor'),
    ).toBeNull();
>>>>>>> origin/develop
  });

  it('shows nothing to edit until the cohort is loaded', () => {
    facade.setCohort(null);
    fixture.detectChanges();

    expect(editor()).toBeNull();
  });

  it('saves an override without reloading the table and announces success', () => {
    service.patchCohortParameters.mockReturnValueOnce(of(saved));

    component.saveParameters(payload);

    expect(service.patchCohortParameters).toHaveBeenCalledWith('cohort-1', 3, payload);
    expect(component.parametersConfiguration()).toEqual(saved);
    expect(service.reload).not.toHaveBeenCalled();
    expect(component.mutationSuccessVersion()).toBe(1);
    expect(successToast).toHaveBeenCalledWith(es.t('courses.parameters.saveSuccessToast'));
    expect(component.isSavingParameters()).toBe(false);
    expect(component.parametersError()).toBeNull();
  });

  it('restores a parameter to its default without reloading the resource', () => {
    const restored: CohortParametersConfiguration = { ...saved, revision: 5, parameters: {} };
    service.restoreCohortParameter.mockReturnValueOnce(of(restored));

    component.restoreParameter('PAR-03');

    expect(service.restoreCohortParameter).toHaveBeenCalledWith('cohort-1', 'PAR-03', 3);
    expect(component.parametersConfiguration()).toEqual(restored);
    expect(service.reload).not.toHaveBeenCalled();
    expect(successToast).toHaveBeenCalledWith(es.t('courses.parameters.restoreSuccessToast'));
  });

  it('wires the editor outputs to the save, restore and retry actions', () => {
    service.patchCohortParameters.mockReturnValueOnce(of(saved));
    service.restoreCohortParameter.mockReturnValueOnce(of(saved));

    editor()!.saveRequested.emit(payload);
    editor()!.restoreRequested.emit('PAR-03');
    editor()!.retryRequested.emit();

    expect(service.patchCohortParameters).toHaveBeenCalledTimes(1);
    expect(service.restoreCohortParameter).toHaveBeenCalledTimes(1);
    expect(service.reload).toHaveBeenCalledTimes(1);
  });

  it('ignores a second request while one is still saving', () => {
    const pending = new Subject<CohortParametersConfiguration>();
    service.patchCohortParameters.mockReturnValueOnce(pending);

    component.saveParameters(payload);
    fixture.detectChanges();
    component.saveParameters(payload);
    component.restoreParameter('PAR-03');

    expect(component.isSavingParameters()).toBe(true);
    expect(editor()!.saving()).toBe(true);
    expect(service.patchCohortParameters).toHaveBeenCalledTimes(1);
    expect(service.restoreCohortParameter).not.toHaveBeenCalled();

    pending.next(saved);
    pending.complete();

    expect(component.isSavingParameters()).toBe(false);
  });

  it('does not save or restore before the configuration is loaded', () => {
    service.value.set(undefined);

    component.saveParameters(payload);
    component.restoreParameter('PAR-03');

    expect(service.patchCohortParameters).not.toHaveBeenCalled();
    expect(service.restoreCohortParameter).not.toHaveBeenCalled();
  });

  it('maps each failed change to a message and keeps the editor usable', () => {
    const cases: [number, string][] = [
      [400, 'invalid'],
      [403, 'forbidden'],
      [503, 'unavailable'],
      [500, 'generic'],
    ];
    for (const [status, key] of cases) {
      failSaveWith(status);
      expect(component.parametersMutationError()).toBe(es.t(`courses.parameters.errors.${key}`));
      expect(component.isSavingParameters()).toBe(false);
    }
    expect(service.reload).not.toHaveBeenCalled();
  });

  it('reads the configuration again when the revision is stale', () => {
    failSaveWith(409);
    expect(component.parametersMutationError()).toBe(es.t('courses.parameters.errors.conflict'));

    service.restoreCohortParameter.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 428 })),
    );
    component.restoreParameter('PAR-03');
    expect(component.parametersMutationError()).toBe(
      es.t('courses.parameters.errors.revisionRequired'),
    );

    expect(service.reload).toHaveBeenCalledTimes(2);
  });

  it('clears the previous error once a change goes through', () => {
    failSaveWith(400);
    service.patchCohortParameters.mockReturnValueOnce(of(saved));

    component.saveParameters(payload);

    expect(component.parametersMutationError()).toBeNull();
  });

  it('explains a failed load and falls back to a generic message', () => {
    service.error.set(new HttpErrorResponse({ status: 503 }));
    expect(component.parametersError()).toBe(es.t('courses.parameters.errors.unavailable'));

    service.error.set(new HttpErrorResponse({ status: 403 }));
    expect(component.parametersError()).toBe(es.t('courses.parameters.errors.forbidden'));

    service.error.set(new Error('offline'));
    expect(component.parametersError()).toBe(es.t('courses.parameters.errors.loadGeneric'));
  });

  it('shows the load error instead of breaking when the backend is unavailable', () => {
    service.error.set(new HttpErrorResponse({ status: 503 }));

    expect(() => fixture.detectChanges()).not.toThrow();

    expect(component.parametersConfiguration()).toBeUndefined();
    expect(editor()!.loading()).toBe(false);
    expect(editor()!.error()).toBe(es.t('courses.parameters.errors.unavailable'));
    expect(text()).toContain(es.t('courses.parameters.errorTitle'));
    expect(text()).not.toContain(es.t('courses.parameters.loading'));
  });

  it('shows the parameters again once a retry succeeds', () => {
    service.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    service.error.set(null);
    fixture.detectChanges();

    expect(component.parametersConfiguration()?.revision).toBe(3);
    expect(component.parametersError()).toBeNull();
  });

  it('locks the parameters of an archived cohort and explains why', () => {
    facade.setCohort({ ...cohort, status: 'ARCHIVED' });
    fixture.detectChanges();

    component.saveParameters(payload);
    component.restoreParameter('PAR-03');

    expect(editor()!.readOnly()).toBe(true);
    expect(text()).toContain(es.t('courses.settings.readOnlyArchived'));
    expect(service.patchCohortParameters).not.toHaveBeenCalled();
    expect(service.restoreCohortParameter).not.toHaveBeenCalled();
  });

  it('shows the parameters read-only to a professor without write access', () => {
    withMembership(false);
    fixture.detectChanges();

    component.saveParameters(payload);

    expect(editor()!.readOnly()).toBe(true);
    expect(text()).toContain(es.t('courses.settings.readOnlyAccess'));
    expect(service.patchCohortParameters).not.toHaveBeenCalled();
  });
  it('saves the complete streak configuration independently of the other parameters', () => {
    const settings = streakSettingsFixture();
    settings.dailyGoal.enabled = true;
    saveStreaks.mockReturnValueOnce(of(settings));
    const streakEditor = fixture.debugElement.query(
      By.directive(CohortStreakSettingsEditorComponent),
    ).componentInstance as CohortStreakSettingsEditorComponent;
    streakEditor.updateEnabled('dailyGoal', true);
    streakEditor.submit();
    fixture.detectChanges();
    expect(saveStreaks).toHaveBeenCalledWith('cohort-1', settings);
    expect(service.patchCohortParameters).not.toHaveBeenCalled();
    expect(component.streakSettings()).toEqual(settings);
    expect(streakEditor.dirty()).toBe(false);
    expect(text()).toContain(es.t('courses.streaks.settings.saved'));
  });

  it('reflects the complete settings returned by the server after a successful save', () => {
    const savedSettings = { ...streakSettingsFixture(), timezone: 'UTC' };
    saveStreaks.mockReturnValueOnce(of(savedSettings));
    const streakEditor = fixture.debugElement.query(
      By.directive(CohortStreakSettingsEditorComponent),
    ).componentInstance as CohortStreakSettingsEditorComponent;

    streakEditor.updateEnabled('dailyGoal', true);
    streakEditor.submit();
    fixture.detectChanges();

    expect(component.streakSettings()).toEqual(savedSettings);
    expect(streakEditor.draft().timezone).toBe('UTC');
    expect(component.streakSaved()).toBe(true);
    expect(text()).toContain(es.t('courses.streaks.settings.saved'));
  });

  it('opens the streak disclosure before focusing an invalid field', async () => {
    const disclosure = fixture.debugElement.query(By.directive(GenericDisclosure))
      .componentInstance as GenericDisclosure;
    const streakEditor = fixture.debugElement.query(
      By.directive(CohortStreakSettingsEditorComponent),
    ).componentInstance as CohortStreakSettingsEditorComponent;
    expect(disclosure.open()).toBe(false);

    streakEditor.updateNumber('dailyGoal', 'targetChallenges', '');
    streakEditor.submit();
    fixture.detectChanges();
    await fixture.whenStable();

    const invalid = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'app-cohort-streak-settings-editor [aria-invalid="true"]',
    );
    expect(disclosure.open()).toBe(true);
    expect(invalid).not.toBeNull();
    expect(document.activeElement).toBe(invalid);
  });

  it('retains the draft after a failed streak save and maps 400, 403 and 404 safely', () => {
    const settings = streakSettingsFixture();
    for (const status of [400, 403, 404]) {
      saveStreaks.mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status, error: { detail: 'Private backend detail' } }),
        ),
      );
      component.saveStreakSettings(settings);
      expect(component.streakSaving()).toBe(false);
      expect(component.streakMutationError()).toBe(
        es.t(
          `courses.streaks.errors.${status === 400 ? 'invalid' : status === 403 ? 'forbidden' : 'notFound'}`,
        ),
      );
      expect(component.streakMutationError()).not.toContain('Private backend detail');
    }
    expect(component.streakSettings()).toEqual(settings);
  });

  it('shows a failed streak load without hiding the other parameters or reading an errored resource', () => {
    streakError.set(new HttpErrorResponse({ status: 404 }));
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.streakSettings()).toBeUndefined();
    expect(editor()).not.toBeNull();
    expect(text()).toContain(es.t('courses.streaks.errors.notFound'));
    expect(component.streakRetryAllowed()).toBe(false);
    streakError.set(new HttpErrorResponse({ status: 503 }));
    expect(component.streakRetryAllowed()).toBe(true);
  });

  it('blocks streak writes for archived cohorts, read-only teachers, missing permission and invalid payloads', () => {
    const settings = streakSettingsFixture();
    facade.setCohort({ ...cohort, status: 'ARCHIVED' });
    component.saveStreakSettings(settings);
    facade.setCohort(cohort);
    withMembership(false);
    component.saveStreakSettings(settings);
    withMembership(true);
    mayConfigure.set(false);
    component.saveStreakSettings(settings);
    mayConfigure.set(true);
    settings.dailyGoal.targetChallenges = 0;
    component.saveStreakSettings(settings);
    expect(saveStreaks).not.toHaveBeenCalled();
  });

  it('allows an administrator to configure streaks but keeps archived cohorts locked', () => {
    user.set({ role: 'ADMIN' });
    mayConfigure.set(false);
    expect(component.readOnlyReason()).not.toBe('');
    expect(component.streakReadOnlyReason()).toBe('');
    component.saveStreakSettings(streakSettingsFixture());
    expect(saveStreaks).toHaveBeenCalledTimes(1);
    facade.setCohort({ ...cohort, status: 'ARCHIVED' });
    component.saveStreakSettings(streakSettingsFixture());
    expect(saveStreaks).toHaveBeenCalledTimes(1);
  });

  it('prevents duplicate saves and guards navigation while saving streak settings', () => {
    const pending = new Subject<CohortStreakSettings>();
    saveStreaks.mockReturnValueOnce(pending);
    component.saveStreakSettings(streakSettingsFixture());
    fixture.detectChanges();
    component.saveStreakSettings(streakSettingsFixture());
    expect(saveStreaks).toHaveBeenCalledTimes(1);
    expect(component.canLeave()).toBe(false);
    pending.next(streakSettingsFixture());
    pending.complete();
    expect(component.streakSaving()).toBe(false);
  });

  it('cancels a pending streak save when the page is destroyed', () => {
    const pending = new Subject<CohortStreakSettings>();
    saveStreaks.mockReturnValueOnce(pending);
    component.saveStreakSettings(streakSettingsFixture());
    expect(pending.observed).toBe(true);
    fixture.destroy();
    expect(pending.observed).toBe(false);
    pending.next({ ...streakSettingsFixture(), timezone: 'UTC' });
    expect(component.streakSaved()).toBe(false);
    expect(component.streakSaving()).toBe(false);
  });
});
