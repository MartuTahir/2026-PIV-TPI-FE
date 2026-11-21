import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { RetestCandidate } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.models';
import { provideChallengeRetestStub } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.testing';
import { EditedChallengeNoticeComponent } from './edited-challenge-notice.component';

const DICTIONARY: Record<string, string> = {
  'courses.editedChallenge.title': 'El desafío cambió',
  'courses.editedChallenge.bodyOne': '{{ count }} intento con una versión anterior.',
  'courses.editedChallenge.bodyMany': '{{ count }} intentos con una versión anterior.',
  'courses.editedChallenge.action': 'Revisar y recalcular',
  'courses.editedChallenge.dismiss': 'Ahora no',
};

const candidate = (attemptId: string, outdated: boolean): RetestCandidate => ({
  attemptId,
  studentId: 'ana',
  gradingKind: 'ENGINE',
  courseCohortId: 'c-1',
  submittedSha: 'sha',
  testsShaUsed: 'old',
  currentQuality: 80,
  currentRevision: 1,
  outdated,
  eligible: true,
  skipReason: null,
  rubricOutdated: false,
});

describe('EditedChallengeNoticeComponent', () => {
  let fixture: ComponentFixture<EditedChallengeNoticeComponent>;
  let candidatesRead = vi.fn();

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const mount = (options: {
    edited?: string | null;
    candidates?: RetestCandidate[];
    canWrite?: boolean;
    allowed?: boolean;
  }): void => {
    candidatesRead = vi.fn(() => of({ candidates: options.candidates ?? [] }));
    const params = new BehaviorSubject(
      convertToParamMap(options.edited ? { editedChallenge: options.edited } : {}),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeI18n(DICTIONARY),
        { provide: ActivatedRoute, useValue: { queryParamMap: params.asObservable() } },
        { provide: PermissionsService, useValue: { can: (): boolean => options.allowed ?? true } },
        provideChallengeRetestStub({ candidates: candidatesRead }),
      ],
    });
    fixture = TestBed.createComponent(EditedChallengeNoticeComponent);
    fixture.componentRef.setInput('canWrite', options.canWrite ?? true);
    fixture.detectChanges();
  };

  afterEach(() => TestBed.resetTestingModule());

  it('says the challenge changed and leads to its recalculation when attempts have an older version', () => {
    mount({ edited: 'ch-1', candidates: [candidate('a-1', true), candidate('a-2', true)] });
    const text = host().textContent ?? '';
    expect(text).toContain('El desafío cambió');
    expect(text).toContain('2 intentos con una versión anterior.');
    expect(
      host().querySelector('a[href="/challenges/practical/recalculation/ch-1"]')?.textContent,
    ).toContain('Revisar y recalcular');
  });

  it('uses the singular for one attempt', () => {
    mount({ edited: 'ch-1', candidates: [candidate('a-1', true)] });
    expect(host().textContent).toContain('1 intento con una versión anterior.');
  });

  it('shows nothing when the teacher did not come from the editor', () => {
    mount({ edited: null, candidates: [candidate('a-1', true)] });
    expect(host().textContent?.trim()).toBe('');
  });

  it('shows nothing when no attempt has an older version', () => {
    mount({ edited: 'ch-1', candidates: [candidate('a-1', false)] });
    expect(host().textContent?.trim()).toBe('');
  });

  it('shows nothing to a teacher who may not write or may not recalculate grades', () => {
    mount({ edited: 'ch-1', candidates: [candidate('a-1', true)], canWrite: false });
    expect(host().textContent?.trim()).toBe('');
    expect(candidatesRead).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    mount({ edited: 'ch-1', candidates: [candidate('a-1', true)], allowed: false });
    expect(host().textContent?.trim()).toBe('');
    expect(candidatesRead).not.toHaveBeenCalled();
  });

  it('drops the mark from the address when dismissed', () => {
    mount({ edited: 'ch-1', candidates: [candidate('a-1', true)] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const dismiss = Array.from(host().querySelectorAll('button')).find(button =>
      button.textContent?.includes('Ahora no'),
    );
    dismiss?.click();
    const extras = navigate.mock.calls[0][1];
    expect(extras?.queryParams).toEqual({ editedChallenge: null });
    expect(extras?.queryParamsHandling).toBe('merge');
    expect(extras?.replaceUrl).toBe(true);
  });
});
