import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import {
  ChallengeType,
  Difficulty,
  PracticalChallengeDetail,
  ProgrammingLanguage,
} from '../../data-access/practical-challenges.models';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { ViewportService } from '../../data-access/viewport.service';
import { AttemptPreparingPageComponent } from './attempt-preparing-page.component';

const CHALLENGE: PracticalChallengeDetail = {
  id: 'chal-1',
  title: 'Suma de números pares',
  statement: 'Escribí sumaPares.',
  difficulty: Difficulty.Basic,
  type: ChallengeType.AlgorithmsWithAutomaticTests,
  language: ProgrammingLanguage.Java,
  repositoryUrl: 'https://example.test/repo',
  versionCommitSha: 'abc',
};

describe('AttemptPreparingPageComponent', () => {
  let fixture: ComponentFixture<AttemptPreparingPageComponent>;
  let handoff: PracticalLaunchHandoff;
  let navigate: ReturnType<typeof vi.fn>;
  const isDesktop = signal(true);
  let requested: () => string | undefined;

  beforeEach(() => {
    isDesktop.set(true);
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [AttemptPreparingPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (k: string): string | null =>
                  ({ courseId: 'c-1', sectionId: 's-1' })[k] ?? null,
              },
            },
          },
        },
        {
          provide: PracticalChallengesService,
          useValue: {
            challengeContextResource: (id: () => string | undefined): HttpResourceRef<unknown> => {
              requested = id;
              return {
                hasValue: () => id() !== undefined,
                value: () => (id() === undefined ? undefined : CHALLENGE),
                isLoading: () => false,
                error: () => undefined,
              } as unknown as HttpResourceRef<unknown>;
            },
          },
        },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
    handoff = TestBed.inject(PracticalLaunchHandoff);
  });

  afterEach(() => fixture?.destroy());

  function render(desafioId = 'chal-1'): void {
    fixture = TestBed.createComponent(AttemptPreparingPageComponent);
    fixture.componentRef.setInput('desafioId', desafioId);
    fixture.detectChanges();
  }

  const query = (selector: string): HTMLElement | null =>
    elementOf(fixture).querySelector(selector);

  it('shows the preparing state with a status region and what does not need an attempt', () => {
    handoff.begin('chal-1', { retry: vi.fn(), cancel: vi.fn() });
    render();

    expect(query('h1')?.textContent).toContain('Suma de números pares');
    expect(query('[data-testid="preparing-status"]')?.getAttribute('role')).toBe('status');
    expect(textOf(fixture)).toContain('Estamos preparando tu intento');
    expect(textOf(fixture)).toContain('Escribí sumaPares.');
    expect(textOf(fixture)).toContain('Java');
    expect(query('[data-testid="preparing-command"]')).not.toBeNull();
    expect(query('[data-testid="preparing-retry"]')).toBeNull();
  });

  it('shows the refusal with a retry that asks the starter to try again', () => {
    const retry = vi.fn();
    handoff.begin('chal-1', { retry, cancel: vi.fn() });
    handoff.fail('Ya usaste todos tus intentos');
    render();

    expect(query('[data-testid="preparing-failure"]')?.textContent).toContain('todos tus intentos');
    expect(query('[data-testid="preparing-status"]')).toBeNull();

    query('[data-testid="preparing-retry"]')?.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('offers the way back to the unit', () => {
    handoff.begin('chal-1', { retry: vi.fn(), cancel: vi.fn() });
    render();

    query('[data-testid="preparing-back"]')?.click();

    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'c-1', 's-1']);
  });

  it('drops the request in flight when the page is left', () => {
    const cancel = vi.fn();
    handoff.begin('chal-1', { retry: vi.fn(), cancel });
    render();

    fixture.destroy();

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(handoff.progress()).toBeNull();
  });

  it('says nothing is in progress when opened directly, and reads nothing', () => {
    render();

    expect(textOf(fixture)).toContain('No se pudo abrir el intento');
    expect(query('[data-testid="preparing-status"]')).toBeNull();
    expect(requested()).toBeUndefined();
  });

  it('ignores a request that belongs to another challenge', () => {
    handoff.begin('other', { retry: vi.fn(), cancel: vi.fn() });
    render('chal-1');

    expect(query('[data-testid="preparing-status"]')).toBeNull();
  });

  it('shows the desktop-only notice on a phone', () => {
    isDesktop.set(false);
    handoff.begin('chal-1', { retry: vi.fn(), cancel: vi.fn() });
    render();

    expect(textOf(fixture)).toContain('Requiere una computadora');
  });
});
