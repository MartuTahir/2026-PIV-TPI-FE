import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';
import { CHALLENGE_SETTINGS_DEFAULTS, ChallengeSettings } from '../../types/challenge-settings';
import { ChallengeRulesCardComponent } from './challenge-rules-card.component';

const settings = (overrides: Partial<ChallengeSettings> = {}): ChallengeSettings => ({
  ...CHALLENGE_SETTINGS_DEFAULTS,
  ...overrides,
});

describe('ChallengeRulesCardComponent', () => {
  let fixture: ComponentFixture<ChallengeRulesCardComponent>;
  let component: ChallengeRulesCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeRulesCardComponent],
      providers: [provideSpanishI18n(), provideFakeAuthoringParameters()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeRulesCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings());
    fixture.detectChanges();
  });

  it('says why the experience field is blocked when its values failed to load, and retries', () => {
    const host = fixture.nativeElement as HTMLElement;
    const retried = vi.fn();
    component.xpRetry.subscribe(retried);

    expect(host.querySelector('.xp-unavailable')).toBeNull();

    fixture.componentRef.setInput('xpUnavailable', true);
    fixture.detectChanges();
    const notice = host.querySelector('.xp-unavailable');

    expect(notice?.textContent).toContain('No pudimos cargar los valores de experiencia');
    notice?.querySelector('button')?.click();
    expect(retried).toHaveBeenCalledTimes(1);
  });

  it('shows the attempts that do not consume lives and writes them back', () => {
    fixture.componentRef.setInput('retries', '2');
    expect(component.retriesNumber()).toBe(2);
    component.updateRetries(5);
    expect(component.retries()).toBe('5');
  });

  describe('choices instead of steppers (course challenge page)', () => {
    function labels(): string[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.field > .lbl'),
        label => label.textContent?.trim() ?? '',
      );
    }

    it('picks the retries from the given choices, keeping a value outside them', () => {
      fixture.componentRef.setInput('retryChoices', [0, 1, 2, 3]);
      fixture.componentRef.setInput('retries', '5');
      fixture.detectChanges();

      expect(labels().some(label => label.startsWith('Intentos que no consumen vidas'))).toBe(true);
      expect(component.retryOptions().map(option => option.value)).toEqual([
        '0',
        '1',
        '2',
        '3',
        '5',
      ]);
      component.setRetries('2');
      expect(component.retries()).toBe('2');
      component.setRetries('dos');
      expect(component.retries()).toBe('2');
    });

    it('switches the time on and off and combines its hours and minutes up to the maximum', () => {
      fixture.componentRef.setInput('timeLimitMax', 24 * 60);
      fixture.detectChanges();

      expect(component.timeHoursMax()).toBe(24);
      component.setTimeLimitOn(true);
      expect(component.settings().timeLimitMinutes).toBe(30);
      expect(component.settings().onTimeLimit).not.toBeNull();

      component.setTimeHours('2');
      expect(component.settings().timeLimitMinutes).toBe(150);
      expect([component.timeHours(), component.timeMinutes()]).toEqual([2, 30]);

      // Zero is kept so the teacher sees why it cannot be, and the card reports it.
      component.setTimeHours('0');
      component.setTimeMinutes('0');
      expect(component.settings().timeLimitMinutes).toBe(0);
      expect(component.hasErrors()).toBe(true);

      component.setTimeMinutes('45');
      component.setTimeLimitOn(false);
      expect(component.settings().timeLimitMinutes).toBeNull();
      component.setTimeLimitOn(true);
      expect(component.settings().timeLimitMinutes).toBe(45);
    });

    it('types the hours and minutes in their boxes, with no note while the time is valid', () => {
      fixture.componentRef.setInput('timeLimitMax', 24 * 60);
      fixture.detectChanges();
      component.setTimeLimitOn(true);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      const boxes = root.querySelectorAll<HTMLInputElement>('.time-parts input[type="number"]');
      expect(boxes.length).toBe(2);
      expect(root.querySelector('.time-note')?.textContent?.trim()).toBe('');

      // Past the top, each box keeps its own: 24 h, 59 min, and never more than 24 h in all.
      component.setTimeMinutes('75');
      expect(component.settings().timeLimitMinutes).toBe(59);
      component.setTimeHours('30');
      expect(component.settings().timeLimitMinutes).toBe(24 * 60);
      component.setTimeHours('');
      component.setTimeMinutes('20');
      expect(component.settings().timeLimitMinutes).toBe(20);
      component.setTimeHours('1.5');
      expect(component.settings().timeLimitMinutes).toBe(20);
    });

    it('switches each AI use on and off on its own', () => {
      fixture.componentRef.setInput('aiSwitches', true);
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('evaluatorAvailable', true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelectorAll('.ai-switches generic-switch').length).toBe(2);
      expect(host.querySelector('.ai-ctl')).toBeNull();
      component.setAiUse('tutor', true);
      component.setAiUse('evaluator', true);
      component.setAiUse('tutor', false);
      expect(component.settings().llmAllowed).toBe(false);
      expect(component.aiEvaluator()).toBe(true);
    });

    it('leaves the store-items switch out when the page puts it beside its item list', () => {
      const host = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
      expect(host.querySelector('#itemsSwitch')).not.toBeNull();

      fixture.componentRef.setInput('itemsField', false);
      fixture.detectChanges();

      expect(host.querySelector('#itemsSwitch')).toBeNull();
    });
  });

  it('keeps an empty time limit as null and clears its action', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ timeLimitMinutes: 20, onTimeLimit: 'CLOSE' }),
    );
    component.updateTimeLimit(null);
    expect(component.settings().timeLimitMinutes).toBeNull();
    expect(component.settings().onTimeLimit).toBeNull();
  });

  it('clears dependent item settings when store items are turned off', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ allowedItemEffects: ['SHIELD'], maxItemsPerAttempt: 2 }),
    );
    component.updateItemsAllowed(false);
    expect(component.settings().itemsAllowed).toBe(false);
    expect(component.settings().allowedItemEffects).toEqual([]);
    expect(component.settings().maxItemsPerAttempt).toBeNull();
  });

  it('shows a server refusal beside the item switch and clears it when the input clears', () => {
    const message = 'El servidor rechazó los efectos permitidos.';
    fixture.componentRef.setInput('validationErrors', { itemsAllowed: message });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#itemsSwitch')?.textContent).toContain(message);

    fixture.componentRef.setInput('validationErrors', {});
    fixture.detectChanges();
    expect(root.querySelector('#itemsSwitch')?.textContent).not.toContain(message);
  });

  it('preserves hidden settings while editing a visible field', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({
        latePolicy: 'REJECT',
        resultsVisibility: 'AFTER_CLOSE',
        allowedItemEffects: ['SHIELD'],
      }),
    );
    component.updateRounding('DOWN');
    expect(component.settings().latePolicy).toBe('REJECT');
    expect(component.settings().resultsVisibility).toBe('AFTER_CLOSE');
    expect(component.settings().allowedItemEffects).toEqual(['SHIELD']);
    expect(component.settings().scoreRounding).toBe('DOWN');
  });

  describe('grading help', () => {
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const lockNote = (): string | undefined =>
      root().querySelector('#gradingLockedNote')?.textContent?.trim();

    it('says on screen that a theoretical challenge does not choose its grading', () => {
      fixture.componentRef.setInput('type', 'THEORETICAL');
      fixture.detectChanges();
      expect(lockNote()).toBe('En los desafíos teóricos la forma de corrección no se elige.');
      // The type may be locked too (editing), so the note never asks to change it.
      expect(lockNote()).not.toContain('Práctico');
    });

    it('keeps the shared field help and no note while a practical challenge chooses it', () => {
      fixture.componentRef.setInput('type', 'PRACTICAL');
      fixture.detectChanges();
      expect(lockNote()).toBeUndefined();
      expect(root().querySelector('app-field-help#gradingHelp button')).not.toBeNull();
    });
  });

  it('keeps the attempts, time and experience summaries read with their fields', () => {
    const root = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('retries', '2');
    fixture.componentRef.setInput('context', {
      retries: null,
      approvalThreshold: null,
      baseXp: 202,
      xpRange: { min: 202, max: 500 },
    });
    fixture.detectChanges();
    const described = (id: string): string | null | undefined =>
      root.querySelector(`[aria-describedby~="${id}"]`)?.tagName.toLowerCase();

    // The testing dictionary leaves `{{count}}` as it is; the app fills it in.
    expect(root.querySelector('#attemptsHint')?.textContent).toContain(
      'intentos que no consumen vidas',
    );
    expect(described('attemptsHint')).toBe('input');
    expect(root.querySelector('#timeHint')?.textContent?.trim()).toBe('Sin límite de tiempo.');
    expect(described('timeHint')).toBe('input');
    expect(root.querySelector('#xpStdLabel')?.textContent?.trim()).toBe(component.xpHint());
    expect(described('xpStdLabel')).toBe('input');
  });

  it('locks theoretical grading at automatic', () => {
    fixture.componentRef.setInput('type', 'THEORETICAL');
    component.updateGradingMode('MANUAL');
    expect(component.gradingLocked()).toBe(true);
    expect(component.settings().gradingMode).toBe('AUTOMATIC');
  });

  const mediumContext = {
    retries: null,
    approvalThreshold: null,
    baseXp: 202,
    xpRange: { min: 202, max: 500 },
  };

  it('keeps every digit typed as the maximum XP, without rounding it through a multiplier', () => {
    fixture.componentRef.setInput('context', mediumContext);
    for (const typed of ['3', '35', '350']) {
      component.updateXp(typed);
      expect(component.xpPoints()).toBe(typed);
    }
    expect(component.settings().xp).toBe(350);
    expect(component.settings().xpSemantics).toBe('MAX_PROPORTIONAL');
  });

  it('rejects invalid text without rewriting it into a different XP value', () => {
    fixture.componentRef.setInput('context', mediumContext);
    component.updateXp('350');

    for (const value of ['350.5', '-350', '350xp', 350.5]) {
      component.updateXp(value);
      expect(component.settings().xp).toBe(350);
      expect(component.xpPoints()).toBe(String(value));
      expect(component.errors()['xp']).not.toBe('');
    }
  });

  it('keeps the product ceiling when the difficulty range is unknown', () => {
    fixture.componentRef.setInput('context', { ...mediumContext, xpRange: null });
    component.updateXp('50001');

    expect(component.errors()['xp']).toContain('50000');
  });

  it('goes back to the flat base of the difficulty when the field is emptied', () => {
    fixture.componentRef.setInput('context', mediumContext);
    component.updateXp('300');
    component.updateXp('');

    expect(component.settings().xp).toBeNull();
    expect(component.settings().xpSemantics).toBe('FLAT');
    expect(component.xpPoints()).toBe('');
    expect(component.xpPlaceholder()).toBe('202');
  });

  it('keeps and explains a loaded flat award when its value changes', () => {
    fixture.componentRef.setInput('context', mediumContext);
    fixture.componentRef.setInput('settings', settings({ xp: 300, xpSemantics: 'FLAT' }));
    fixture.detectChanges();

    expect(component.xpLabel()).toBe('XP a otorgar');
    expect(component.xpHint()).toContain('Entrega 300 XP fijas al aprobar');
    component.updateXp('350');

    expect(component.settings().xp).toBe(350);
    expect(component.settings().xpSemantics).toBe('FLAT');
    expect(component.xpHint()).toContain('Entrega 350 XP fijas al aprobar');
  });

  it('does not reject loaded XP until the professor edits it', () => {
    fixture.componentRef.setInput('context', mediumContext);
    fixture.componentRef.setInput(
      'settings',
      settings({ coins: 100001, timeLimitMinutes: 0, xp: 150 }),
    );
    fixture.detectChanges();

    expect(Object.keys(component.errors()).sort()).toEqual(['coins', 'timeLimitMinutes']);
    expect(component.hasErrors()).toBe(true);

    component.updateXp('150');
    expect(component.errors()['xp']).toContain('202');
    expect(component.errors()['xp']).toContain('500');
    expect(component.hasErrors()).toBe(true);
  });

  it('rejects loaded XP when the difficulty window changes but accepts it when unchanged', () => {
    fixture.componentRef.setInput('context', mediumContext);
    fixture.componentRef.setInput('settings', settings({ xp: 500 }));
    fixture.detectChanges();

    fixture.componentRef.setInput('context', {
      ...mediumContext,
      baseXp: 80,
      xpRange: { min: 0, max: 202 },
    });
    fixture.detectChanges();
    expect(component.errors()['xp']).toContain('202');
    expect(component.hasErrors()).toBe(true);

    // Editing another setting keeps the window of the new difficulty in force.
    component.updateCoins('70');
    fixture.detectChanges();
    expect(component.errors()['xp']).toContain('202');

    fixture.componentRef.setInput('context', mediumContext);
    fixture.componentRef.setInput('settings', settings({ xp: 150 }));
    fixture.detectChanges();
    expect(component.errors()['xp']).toBeUndefined();
    expect(component.hasErrors()).toBe(false);
  });

  it('accepts both ends of the difficulty range', () => {
    fixture.componentRef.setInput('context', mediumContext);
    for (const xp of [202, 500]) {
      fixture.componentRef.setInput('settings', settings({ xp }));
      expect(component.errors()).toEqual({});
    }
  });

  it('allows empty settings and a null XP', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ coins: null, timeLimitMinutes: null, xp: null }),
    );

    expect(component.errors()).toEqual({});
    expect(component.hasErrors()).toBe(false);
  });

  describe('AI usage block', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('settings', settings({ llmAllowed: false }));
      fixture.detectChanges();
    });

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const chips = (): HTMLButtonElement[] =>
      Array.from(root().querySelectorAll<HTMLButtonElement>('generic-filter-chips button'));
    const aiTutor = (): HTMLButtonElement => chips()[0];
    const aiEval = (): HTMLButtonElement => chips()[1];
    const chipsDescribedBy = (): string | null =>
      root().querySelector('generic-filter-chips')?.getAttribute('aria-describedby') ?? null;
    const evalReason = (): string | null =>
      root().querySelector<HTMLElement>('#aiEvalReason')?.textContent?.trim() ?? null;
    const aiHint = (): HTMLElement => root().querySelector<HTMLElement>('#aiHint')!;

    it('renders disabled state and correct hint for each permission', () => {
      // Default: 'none'
      expect(component.aiPermission()).toBe('none');
      expect(aiTutor().disabled).toBe(true);
      expect(aiTutor().getAttribute('aria-pressed')).toBe('false');
      expect(aiEval().disabled).toBe(true);
      expect(aiEval().getAttribute('aria-pressed')).toBe('false');
      expect(aiHint().textContent).toContain(
        'El uso de IA se habilita al crear el desafío desde un curso.',
      );

      // 'checking'
      fixture.componentRef.setInput('aiPermission', 'checking');
      fixture.detectChanges();
      expect(aiTutor().disabled).toBe(true);
      expect(aiEval().disabled).toBe(true);
      expect(aiHint().textContent).toContain('Verificando si el curso permite IA…');

      // 'denied'
      fixture.componentRef.setInput('aiPermission', 'denied');
      fixture.detectChanges();
      expect(aiTutor().disabled).toBe(true);
      expect(aiEval().disabled).toBe(true);
      expect(aiHint().textContent).toContain('Este curso no tiene habilitado el uso de IA.');
      expect(aiHint().classList).toContain('hint-notice');

      // 'unknown'
      fixture.componentRef.setInput('aiPermission', 'unknown');
      fixture.detectChanges();
      expect(aiTutor().disabled).toBe(true);
      expect(aiEval().disabled).toBe(true);
      expect(aiHint().textContent).toContain('No se pudo verificar si el curso permite IA.');

      // 'allowed'
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.detectChanges();
      expect(aiTutor().disabled).toBe(false);
      // Evaluator still disabled because evaluatorAvailable is false by default
      expect(aiEval().disabled).toBe(true);
      // Usable: no notice on screen; the live region stays for the next one.
      expect(root().querySelector('#aiHint')).toBeNull();
      expect(root().querySelector('.ai-live[aria-live="polite"]')).not.toBeNull();
    });

    it('disables the AI block when card disabled is true', () => {
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('evaluatorAvailable', true);
      fixture.componentRef.setInput('disabled', true);
      fixture.detectChanges();

      expect(aiTutor().disabled).toBe(true);
      expect(aiEval().disabled).toBe(true);
    });

    it('locks AI block when aiLocked is true and displays the edit locked hint', () => {
      fixture.componentRef.setInput('settings', settings({ llmAllowed: true }));
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('aiLocked', true);
      fixture.detectChanges();

      expect(aiTutor().disabled).toBe(true);
      expect(aiTutor().getAttribute('aria-pressed')).toBe('true');
      expect(aiEval().disabled).toBe(true);
      expect(aiHint().textContent).toContain('El uso de IA no se puede cambiar al editar.');

      // Clicking does not change settings
      expect(component.settings().llmAllowed).toBe(true);
      aiTutor().click();
      expect(component.settings().llmAllowed).toBe(true);
    });

    it('turns the Tutor and the Evaluator on and off independently', () => {
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('evaluatorAvailable', true);
      fixture.detectChanges();

      expect(aiTutor().getAttribute('aria-pressed')).toBe('false');
      expect(aiEval().getAttribute('aria-pressed')).toBe('false');

      aiEval().click();
      fixture.detectChanges();
      expect(component.settings().llmAllowed).toBe(false);
      expect(component.aiEvaluator()).toBe(true);
      expect(aiEval().getAttribute('aria-pressed')).toBe('true');

      aiTutor().click();
      fixture.detectChanges();
      expect(component.settings().llmAllowed).toBe(true);
      expect(component.aiEvaluator()).toBe(true);
      expect(aiTutor().getAttribute('aria-pressed')).toBe('true');

      aiEval().click();
      fixture.detectChanges();
      expect(component.settings().llmAllowed).toBe(true);
      expect(component.aiEvaluator()).toBe(false);

      aiTutor().click();
      fixture.detectChanges();
      expect(component.settings().llmAllowed).toBe(false);
      expect(component.aiEvaluator()).toBe(false);
    });

    it('handles Evaluator chip disabled states and translated reasons as visible text', () => {
      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('evaluatorAvailable', false);

      // Theoretical reason
      fixture.componentRef.setInput('evaluatorReason', 'theoretical');
      fixture.detectChanges();
      expect(aiEval().disabled).toBe(true);
      expect(chipsDescribedBy()).toBe('aiEvalReason');
      expect(evalReason()).toBe(
        'En teóricos la IA solo sugiere la corrección de respuestas abiertas.',
      );

      // Inline practical reason
      fixture.componentRef.setInput('evaluatorReason', 'inlinePractical');
      fixture.detectChanges();
      expect(aiEval().disabled).toBe(true);
      expect(evalReason()).toBe('La nota con IA solo está disponible en prácticos de repositorio.');

      // Manual grading reason
      fixture.componentRef.setInput('evaluatorReason', 'manual');
      fixture.detectChanges();
      expect(aiEval().disabled).toBe(true);
      expect(evalReason()).toBe('Con corrección manual no se usa la nota con IA.');

      // Clicking disabled evaluator chip does not toggle aiEvaluator
      aiEval().click();
      fixture.detectChanges();
      expect(component.aiEvaluator()).toBe(false);

      // When available, enabled and title removed
      fixture.componentRef.setInput('evaluatorAvailable', true);
      fixture.componentRef.setInput('evaluatorReason', '');
      fixture.detectChanges();
      expect(aiEval().disabled).toBe(false);
      expect(chipsDescribedBy()).toBeNull();
      expect(evalReason()).toBeNull();
    });

    it('announces the notice once and skips the evaluator reason while editing', () => {
      fixture.componentRef.setInput('aiPermission', 'denied');
      fixture.detectChanges();
      expect(aiHint().closest('[aria-live="polite"]')).not.toBeNull();
      // One live region around the notice, never a second one inside it.
      expect(aiHint().querySelectorAll('[aria-live]').length).toBe(0);
      expect(root().textContent?.split(aiHint().textContent?.trim() ?? '\u0000').length).toBe(2);

      fixture.componentRef.setInput('aiPermission', 'allowed');
      fixture.componentRef.setInput('evaluatorAvailable', false);
      fixture.componentRef.setInput('evaluatorReason', 'manual');
      fixture.detectChanges();
      // The reason is on screen and read with the chips.
      expect(evalReason()).not.toBeNull();
      expect(root().querySelector('#aiEvalReason')?.classList).toContain('hint-notice');

      fixture.componentRef.setInput('aiLocked', true);
      fixture.detectChanges();
      expect(evalReason()).toBeNull();
      expect(chipsDescribedBy()).toBeNull();
    });

    it('offers a real retry button only when the permission could not be verified', () => {
      let retryCount = 0;
      component.aiRetry.subscribe(() => {
        retryCount++;
      });
      const retry = (): HTMLButtonElement | null =>
        root().querySelector<HTMLButtonElement>('#aiHint button.ai-retry');

      for (const state of ['allowed', 'denied', 'checking', 'none'] as const) {
        fixture.componentRef.setInput('aiPermission', state);
        fixture.detectChanges();
        expect(retry()).toBeNull();
        expect(root().querySelector('#aiHint')?.getAttribute('tabindex') ?? null).toBeNull();
      }

      fixture.componentRef.setInput('aiPermission', 'unknown');
      fixture.detectChanges();
      expect(aiHint().getAttribute('role')).toBeNull();
      expect(retry()?.type).toBe('button');
      expect(retry()?.textContent?.trim()).toBe('Reintentar');
      retry()!.click();
      expect(retryCount).toBe(1);

      // Editing never verifies the permission, so there is nothing to retry.
      fixture.componentRef.setInput('aiLocked', true);
      fixture.detectChanges();
      expect(retry()).toBeNull();
      expect(retryCount).toBe(1);
    });
  });
});
