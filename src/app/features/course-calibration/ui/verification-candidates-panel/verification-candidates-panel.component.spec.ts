import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { TeacherRulesService } from '../../data-access/teacher-rules-api';
import { VerificationCandidateList } from '../../data-access/teacher-rules.models';
import { VerificationCandidatesPanelComponent } from './verification-candidates-panel.component';

const served = (patch: Partial<VerificationCandidateList> = {}): VerificationCandidateList => ({
  items: [
    {
      attempt_id: '123e4567-e89b-12d3-a456-426614174000',
      state: 'CANDIDATE',
      resolved_at: '2026-11-17T12:00:00Z',
    },
    {
      attempt_id: '99999999-e89b-12d3-a456-426614174000',
      state: 'INVALID',
      resolved_at: '2026-11-16T12:00:00Z',
    },
  ],
  missing_transcripts: 1,
  overflow: 0,
  ...patch,
});

describe('VerificationCandidatesPanelComponent', () => {
  let fixture: ComponentFixture<VerificationCandidatesPanelComponent>;
  let candidates: ReturnType<typeof vi.fn>;

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      TestBed.tick();
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    fixture.detectChanges();
  };

  const setup = async (
    answer: () => Observable<VerificationCandidateList> = () => of(served()),
  ): Promise<void> => {
    TestBed.resetTestingModule();
    candidates = vi.fn(answer);
    TestBed.configureTestingModule({
      imports: [VerificationCandidatesPanelComponent],
      providers: [provideSpanishI18n(), { provide: TeacherRulesService, useValue: { candidates } }],
    });
    fixture = TestBed.createComponent(VerificationCandidatesPanelComponent);
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.detectChanges();
    await settle();
  };

  beforeEach(() => TestBed.resetTestingModule());

  it('shows it is loading', async () => {
    await setup(() => new Subject<VerificationCandidateList>());
    expect(textOf(fixture)).toContain('Cargando');
  });

  it('lists each case as valid, or invalid because the transcript is missing, and warns', async () => {
    await setup();
    const text = textOf(fixture);
    expect(candidates).toHaveBeenCalledWith('c1');
    expect(text).toContain('Casos de prueba candidatos');
    expect(text).toContain('Caso 123e4567');
    expect(text).toContain('Válido');
    expect(text).toContain('No sirve: falta la transcripción');
    expect(text).toContain('1 caso(s) no se pueden usar');
    expect(text).not.toContain('más de los 12');
  });

  it('warns when there are more cases than the twelve that fit', async () => {
    await setup(() => of(served({ missing_transcripts: 0, overflow: 3 })));
    expect(textOf(fixture)).toContain('3 caso(s) más de los 12 que entran');
    expect(textOf(fixture)).not.toContain('no se pueden usar');
  });

  it('says there are no cases yet', async () => {
    await setup(() => of(served({ items: [], missing_transcripts: 0 })));
    expect(textOf(fixture)).toContain('Todavía no hay casos resueltos');
  });

  it('says why it failed and reads again on retry', async () => {
    await setup(() =>
      throwError(
        () =>
          new ApiError(
            {
              type: 'about:blank',
              title: 't',
              status: 403,
              detail: 'Sin permiso',
            } as ProblemDetails,
            null,
          ),
      ),
    );
    expect(textOf(fixture)).toContain('No tenés permiso para ver los casos');
    expect(textOf(fixture)).toContain('Sin permiso');
    candidates.mockImplementation(() => of(served()));
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(item => item.textContent?.trim() === 'Reintentar');
    retry?.click();
    await settle();
    expect(textOf(fixture)).toContain('Caso 123e4567');
  });

  it('shows no date for an unreadable one', async () => {
    await setup();
    const component = fixture.componentInstance;
    expect(
      component.resolvedOn({ attempt_id: 'x', state: 'CANDIDATE', resolved_at: 'nunca' }),
    ).toBe('');
  });
});
