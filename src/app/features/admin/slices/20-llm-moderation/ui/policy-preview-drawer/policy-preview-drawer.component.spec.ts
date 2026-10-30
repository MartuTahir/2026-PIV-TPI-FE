import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { VERSION_1 } from '../../data-access/moderation.fixture';
import { PolicyPreview } from '../../data-access/moderation.models';
import { PolicyPreviewDrawerComponent } from './policy-preview-drawer.component';

const FAILING: PolicyPreview = {
  version: 1,
  goldenVersion: 1,
  activeVersion: 2,
  diff: [{ kind: 'THRESHOLD', key: 'omni-moderation.media', from: '0.9', to: '0.86' }],
  exams: [
    {
      provider: 'omni-moderation',
      decides: false,
      cases: 100,
      blocking: 40,
      blocked: 1,
      severityHits: 60,
      falsePositives: [],
      missedBlocks: [],
    },
    {
      provider: 'llama-guard',
      decides: true,
      cases: 100,
      blocking: 40,
      blocked: 37,
      severityHits: 80,
      falsePositives: ['g-003'],
      missedBlocks: ['g-040', 'g-041', 'g-042'],
    },
  ],
  meetsTarget: false,
};

describe('PolicyPreviewDrawerComponent', () => {
  let fixture: ComponentFixture<PolicyPreviewDrawerComponent>;
  let drawer: PolicyPreviewDrawerComponent;

  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [PolicyPreviewDrawerComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    });
    fixture = TestBed.createComponent(PolicyPreviewDrawerComponent);
    drawer = fixture.componentInstance;
    fixture.componentRef.setInput('version', VERSION_1);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => fixture?.destroy());

  it('exams_putTheDecidingProviderFirst_andJudgeItByTheTarget', () => {
    render({ preview: FAILING, activeVersion: 2, canActivate: true });

    const [deciding, backup] = drawer.exams();
    expect(deciding.provider).toBe('llama-guard');
    expect(deciding.rate).toBe(93);
    // 93 % is above the 90 % target, but one false positive fails it.
    expect(deciding.passes).toBe(false);
    expect(backup.decides).toBe(false);
  });

  it('failedCases_linkToTheCaseInTheCorpus', () => {
    const host = render({ preview: FAILING, activeVersion: 2 });

    const links = [...host.querySelectorAll<HTMLAnchorElement>('a.ref-link')].map(link =>
      link.getAttribute('href'),
    );
    expect(links).toContain('/admin/llm/moderation/corpus?dataset=GOLDEN&ref=g-003');
    expect(links).toContain('/admin/llm/moderation/corpus?dataset=GOLDEN&ref=g-040');
  });

  it('anOlderVersion_isARollback', () => {
    const host = render({ preview: FAILING, activeVersion: 2, canActivate: true });

    expect(drawer.isRollback()).toBe(true);
    expect(host.textContent).toContain('No aprueba el examen');
    expect(host.textContent).toContain('Volver a esta versión');
  });

  it('aFailedExam_namesTheMissingAnswers_andOffersNoActivation', () => {
    const host = render({
      error: 'Faltan respuestas guardadas.',
      missing: { 'llama-guard': 90 },
      canActivate: true,
    });

    expect(drawer.subtitle()).toBe('No se pudo examinar');
    expect(host.textContent).toContain('llama-guard: faltan 90 respuestas del golden');
    expect(host.textContent).not.toContain('Activar esta versión');
  });
});
