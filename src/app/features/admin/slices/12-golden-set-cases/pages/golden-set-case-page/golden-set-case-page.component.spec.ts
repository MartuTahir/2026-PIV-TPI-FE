import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GoldenSetCase,
  GoldenSetDetail,
} from '../../../../../course-calibration/data-access/calibration.models';
import { llmProblem } from '../../../../../course-calibration/data-access/calibration-error.testing';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import { GoldenSetCasePageComponent } from './golden-set-case-page.component';

const SCORES = { AUTONOMY: 80, CLARITY: 70, PROGRESSION: 60, COMPLIANCE: 90, EFFICIENCY: 75 };

const STORED: GoldenSetCase = {
  id: 'case-1',
  order: 0,
  transcript: [
    { role: 'TUTOR', content: '¿Qué probaste?', position: 1 },
    { role: 'STUDENT', content: 'No entiendo la recursión', position: 0 },
  ],
  reference_scores: SCORES,
  challengeContext: { externalChallengeId: 'REC-1', statement: 'Factorial recursivo' },
  metadata: { source: 'REAL', lang: 'es' },
  author: 'admin-1',
  review_state: 'DRAFT',
  score_justifications: { AUTONOMY: 'Pidió pistas, no la solución' },
};

function version(
  state: GoldenSetDetail['state'],
  cases: GoldenSetCase[] = [STORED],
): GoldenSetDetail {
  return { id: 'gs1', family_id: 'f1', name: 'Institucional', version: 1, state, cases };
}

describe('GoldenSetCasePageComponent (institutional)', () => {
  let fixture: ComponentFixture<GoldenSetCasePageComponent>;
  let page: GoldenSetCasePageComponent;
  let resource: FakeResource<GoldenSetDetail | undefined>;
  let service: { addCase: ReturnType<typeof vi.fn>; updateCase: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  const writeGranted = signal(true);

  beforeEach(() => writeGranted.set(true));

  function render(caseId: string, detail: GoldenSetDetail = version('DRAFT')): HTMLElement {
    resource = fakeResource<GoldenSetDetail | undefined>(detail);
    service = {
      addCase: vi.fn(() => of({ id: 'case-new', order: 1 })),
      updateCase: vi.fn(() => of({ id: 'case-1', order: 0 })),
    };
    TestBed.configureTestingModule({
      imports: [GoldenSetCasePageComponent],
      providers: [
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => writeGranted() } },
        provideRouter([]),
        {
          provide: InstitutionalGoldenSetsService,
          useValue: {
            ...service,
            detailResource: (): FakeResource<GoldenSetDetail | undefined> => resource,
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    navigate = vi.fn(() => Promise.resolve(true));
    TestBed.inject(Router).navigateByUrl = navigate as unknown as Router['navigateByUrl'];
    fixture = TestBed.createComponent(GoldenSetCasePageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('versionId', 'gs1');
    fixture.componentRef.setInput('caseId', caseId);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  it('keeps an existing draft case readable but blocks save when write permission is revoked', () => {
    const host = render('case-1');
    writeGranted.set(false);
    fixture.detectChanges();
    expect(page.messages()).toHaveLength(2);
    expect(page.editable()).toBe(false);
    expect(host.querySelector('generic-textarea textarea')?.hasAttribute('disabled')).toBe(true);
    page.save();
    expect(service.updateCase).not.toHaveBeenCalled();
    expect(service.addCase).not.toHaveBeenCalled();
  });

  it('editing round-trips every field, including the ones the screen does not show', () => {
    render('case-1');

    expect(page.messages().map(item => item.content)).toEqual([
      'No entiendo la recursión',
      '¿Qué probaste?',
    ]);
    page.setScore('CLARITY', '65');
    page.save();

    expect(service.updateCase).toHaveBeenCalledWith('gs1', 'case-1', {
      transcript: [
        { role: 'STUDENT', content: 'No entiendo la recursión', position: 0 },
        { role: 'TUTOR', content: '¿Qué probaste?', position: 1 },
      ],
      challengeContext: { externalChallengeId: 'REC-1', statement: 'Factorial recursivo' },
      metadata: { source: 'REAL', lang: 'es' },
      reference_scores: { ...SCORES, CLARITY: 65 },
      score_justifications: { AUTONOMY: 'Pidió pistas, no la solución' },
    });
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/cases/gs1');
  });

  it('a new case is created with the five institutional scores, not updated', () => {
    render('new', version('DRAFT', []));

    page.setContent(0, 'Mi código no termina nunca');
    for (const [key, value] of Object.entries(SCORES)) {
      page.setScore(key, String(value));
    }
    page.save();

    expect(service.updateCase).not.toHaveBeenCalled();
    expect(service.addCase).toHaveBeenCalledWith('gs1', {
      transcript: [{ role: 'STUDENT', content: 'Mi código no termina nunca', position: 0 }],
      challengeContext: null,
      metadata: null,
      reference_scores: SCORES,
      score_justifications: null,
    });
  });

  it('moving and removing messages keeps the positions and carries their errors', () => {
    render('new', version('DRAFT', []));
    page.setContent(0, 'Hola');
    page.addMessage();
    page.addMessage();
    page.setContent(2, 'Chau');
    page.save();
    expect(page.errorOf('message.1')).toBe('courses.calibration.caseEditor.errors.emptyMessage');

    page.moveMessage(1, -1);
    expect(page.errorOf('message.0')).toBe('courses.calibration.caseEditor.errors.emptyMessage');
    expect(page.payload().transcript.map(item => item.position)).toEqual([0, 1, 2]);

    page.removeMessage(0);
    expect(page.errorOf('message.0')).toBe('');
    expect(page.messages().length).toBe(2);
  });

  it('does not save without a message or with a score out of range, and points to the field', () => {
    render('new', version('DRAFT', []));

    page.setScore('AUTONOMY', '120');
    page.save();

    expect(service.addCase).not.toHaveBeenCalled();
    expect(page.errorOf('messages')).toBe('courses.calibration.caseEditor.errors.messages');
    expect(page.errorOf('score.AUTONOMY')).toBe('courses.calibration.caseEditor.errors.score');
    expect(page.errorOf('score.CLARITY')).toBe('courses.calibration.caseEditor.errors.score');
  });

  it('a score llm-service rejects is shown on its field; another field is a generic failure', () => {
    render('case-1');
    service.updateCase.mockReturnValue(throwError(() => llmProblem(400, { field: 'EFFICIENCY' })));
    page.save();
    expect(page.errorOf('score.EFFICIENCY')).toBe('courses.calibration.caseEditor.errors.score');
    expect(navigate).not.toHaveBeenCalled();

    service.updateCase.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { field: 'transcript' } })),
    );
    page.save();
    expect(page.saveError()).toBe(true);
  });

  it('a case of a published version is read-only, and unknown until the version loads', () => {
    const host = render('case-1', version('PUBLISHED'));
    page.save();
    expect(page.editable()).toBe(false);
    expect(service.updateCase).not.toHaveBeenCalled();
    expect(host.textContent).toContain('admin.goldenSetCases.case.readOnlyBody');

    resource.value.set(undefined);
    resource.error.set(new Error('down'));
    TestBed.tick();
    expect(page.editable()).toBe(false);
    expect(page.notFound()).toBe(false);
  });

  it('a 409 says the version no longer takes the case, not a generic failure', () => {
    const host = render('new', version('DRAFT', []));
    service.addCase.mockReturnValue(throwError(() => llmProblem(409)));
    page.setContent(0, 'Mi código no termina nunca');
    for (const [key, value] of Object.entries(SCORES)) {
      page.setScore(key, String(value));
    }

    page.save();
    fixture.detectChanges();

    expect(page.saveError()).toBe(true);
    expect(page.saveErrorKey()).toBe('courses.calibration.caseEditor.errors.conflict');
    expect(host.textContent).toContain('courses.calibration.caseEditor.errors.conflict');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lets the admin leave at once while nothing changed', () => {
    render('case-1');

    expect(page.dirty()).toBe(false);
    expect(page.canLeave()).toBe(true);
  });

  it('asks before leaving with unsaved changes, and keeps them when the admin stays', async () => {
    const host = render('case-1');
    page.setNote('CLARITY', 'Explica con ejemplos');
    expect(page.dirty()).toBe(true);

    const answer = page.canLeave();
    fixture.detectChanges();

    expect(answer).toBeInstanceOf(Promise);
    expect(host.textContent).toContain('admin.goldenSetCases.case.leave.title');
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'))
      .find(button => button.textContent?.includes('admin.goldenSetCases.case.leave.stay'))!
      .click();

    await expect(answer).resolves.toBe(false);
    expect(page.noteOf('CLARITY')).toBe('Explica con ejemplos');
  });

  it('leaves without saving when the admin confirms it', async () => {
    const host = render('case-1');
    page.setScore('CLARITY', '10');

    const answer = page.canLeave();
    fixture.detectChanges();
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'))
      .find(button => button.textContent?.includes('admin.goldenSetCases.case.leave.confirm'))!
      .click();

    await expect(answer).resolves.toBe(true);
  });

  it('does not ask on the way back after a save', () => {
    render('case-1');
    page.setScore('CLARITY', '65');

    page.save();

    expect(page.dirty()).toBe(false);
    expect(page.canLeave()).toBe(true);
  });

  it('a case the version does not hold is reported as not found', () => {
    const host = render('case-9');

    expect(page.notFound()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.caseEditor.notFound');
  });
});
