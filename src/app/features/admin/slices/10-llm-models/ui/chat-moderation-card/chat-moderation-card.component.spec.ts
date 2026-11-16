import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ModelChoice } from '../../data-access/function-models.models';
import { ChatModerationCardComponent } from './chat-moderation-card.component';

const classifier = (
  ref: string,
  modelId: string,
  recommended: boolean,
  deploymentId: string | null = 'd1',
): ModelChoice => ({
  ref,
  credentialId: ref.split('|')[0],
  providerName: 'Groq',
  modelId,
  kind: 'moderation',
  deploymentId,
  deploymentIds: deploymentId ? [deploymentId] : [],
  origin: 'platform',
  recommendedFor: recommended ? ['SOCIAL_MODERATION'] : [],
});

const CHOICES: readonly ModelChoice[] = [
  classifier('p1|openai/gpt-oss-safeguard-20b', 'openai/gpt-oss-safeguard-20b', false),
  classifier('p2|omni-moderation-latest', 'omni-moderation-latest', true, null),
  { ...classifier('p1|llama-3.3-70b-versatile', 'llama-3.3-70b-versatile', false), kind: 'chat' },
];

describe('ChatModerationCardComponent', () => {
  let fixture: ComponentFixture<ChatModerationCardComponent>;
  let card: ChatModerationCardComponent;

  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ChatModerationCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ChatModerationCardComponent);
    card = fixture.componentInstance;
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  it('showsItsNameAndTheTwoSelectors', () => {
    const host = render({ choices: CHOICES });
    card.drawerOpen.set(true);
    fixture.detectChanges();

    expect(text(host)).toContain('Moderador del chat');
    expect(text(host)).toContain('Principal');
    expect(text(host)).toContain('Respaldo');
    expect(host.querySelectorAll('generic-select').length).toBe(2);
  });

  it('failedToLoad_saysSoAndOffersRetry_withoutSelectorsThatWouldReplaceTheAssignment', () => {
    const host = render({ choices: CHOICES, failed: true });
    card.drawerOpen.set(true);
    fixture.detectChanges();
    let retried = 0;
    card.retry.subscribe(() => retried++);

    expect(text(host)).toContain('No se pudo cargar el moderador del chat');
    expect(host.querySelectorAll('generic-select').length).toBe(0);

    const retry = Array.from(host.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Reintentar',
    );
    retry?.click();
    expect(retried).toBe(1);
  });

  it('isActive_andSaysUnsavedWhileTheSelectorsHaveChanges', () => {
    render({ choices: CHOICES });

    expect(card.status().text).toBe('Activo');
    expect(card.status().tone).toBe('success');

    card.pickPrincipal('p1|openai/gpt-oss-safeguard-20b');
    fixture.detectChanges();

    expect(card.status().text).toBe('Sin guardar');
    expect(card.status().tone).toBe('primary');

    card.discard();
    fixture.detectChanges();
    expect(card.status().text).toBe('Activo');
  });

  it('showsASkeletonWhileTheAssignmentLoads', () => {
    const host = render({ loading: true });

    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    expect(host.querySelector('[aria-busy="true"]')?.getAttribute('aria-label')).toBe(
      'Cargando el moderador del chat',
    );
    expect(host.querySelectorAll('generic-select').length).toBe(0);
  });

  it('cannot save while the assignment is loading', () => {
    render({ choices: CHOICES, loading: true });
    const saved: unknown[] = [];
    card.saveRequested.subscribe(value => saved.push(value));
    card.pickPrincipal('p1|openai/gpt-oss-safeguard-20b');
    expect(card.canSave()).toBe(false);
    card.save();
    expect(saved).toEqual([]);
  });

  describe('assigning the classifiers', () => {
    const selects = (host: HTMLElement): NodeListOf<HTMLElement> =>
      host.querySelectorAll('generic-select');

    it('offersOnlyModerationClassifiers_withTheRecommendedFirstAndBadged', () => {
      const host = render({ choices: CHOICES });
      card.drawerOpen.set(true);
      fixture.detectChanges();

      expect(selects(host).length).toBe(2);
      expect(card.principalOptions().map(option => option.value)).toEqual([
        'p2|omni-moderation-latest',
        'p1|openai/gpt-oss-safeguard-20b',
      ]);
      expect(card.principalOptions()[0].badge?.ariaLabel).toBe('Recomendado');
      expect(card.principalOptions()[1].badge).toBeUndefined();
    });

    it('theBadgeIsDroppedOnThePickedRow', () => {
      render({
        choices: CHOICES,
        saved: { principal: 'p2|omni-moderation-latest', backups: [] },
      });

      expect(card.principalOptions()[0].badge).toBeUndefined();
      expect(card.backupOptions()[0].badge).toBeDefined();
    });

    it('savesThePrincipalAndTheBackup_afterAChange', () => {
      const host = render({ choices: CHOICES });
      card.drawerOpen.set(true);
      fixture.detectChanges();
      const saved: unknown[] = [];
      card.saveRequested.subscribe(draft => saved.push(draft));

      card.pickPrincipal('p1|openai/gpt-oss-safeguard-20b');
      card.pickBackup('p2|omni-moderation-latest');
      fixture.detectChanges();
      expect(card.dirty()).toBe(true);
      expect(text(host)).toContain('Guardar');
      card.save();

      expect(saved).toEqual([
        {
          principal: 'p1|openai/gpt-oss-safeguard-20b',
          backups: ['p2|omni-moderation-latest'],
        },
      ]);
    });

    it('goesWithoutBackup_whenItIsCleared', () => {
      render({
        choices: CHOICES,
        saved: {
          principal: 'p1|openai/gpt-oss-safeguard-20b',
          backups: ['p2|omni-moderation-latest'],
        },
      });

      card.pickBackup('');

      expect(card.draft().backups).toEqual([]);
      expect(card.dirty()).toBe(true);
    });

    it('doesNotSaveWithoutAPrincipalOrWithTheSameModelTwice', () => {
      const host = render({ choices: CHOICES });
      card.drawerOpen.set(true);
      fixture.detectChanges();
      const saved: unknown[] = [];
      card.saveRequested.subscribe(draft => saved.push(draft));

      card.pickBackup('p2|omni-moderation-latest');
      card.save();
      card.pickPrincipal('p2|omni-moderation-latest');
      fixture.detectChanges();
      card.save();

      expect(saved).toEqual([]);
      expect(card.sameModel()).toBe(true);
      expect(text(host)).toContain('tienen que ser modelos distintos');
    });

    it('testsEachPickedModel_andShowsTheResult', () => {
      const host = render({
        choices: CHOICES,
        saved: {
          principal: 'p1|openai/gpt-oss-safeguard-20b',
          backups: ['p2|omni-moderation-latest'],
        },
      });
      card.drawerOpen.set(true);
      fixture.detectChanges();
      const tested: string[] = [];
      card.testRequested.subscribe(ref => tested.push(ref));
      const probar = (): HTMLButtonElement[] =>
        [...host.querySelectorAll('generic-button')]
          .map(button => button.querySelector('button'))
          .filter(
            (button): button is HTMLButtonElement => button?.textContent?.trim() === 'Probar',
          );

      expect(probar().length).toBe(2);
      probar()[0].click();
      probar()[1].click();
      expect(tested).toEqual(['p1|openai/gpt-oss-safeguard-20b', 'p2|omni-moderation-latest']);

      fixture.componentRef.setInput('tests', {
        'p1|openai/gpt-oss-safeguard-20b': { status: 'ok', latencyMs: 320 },
        'p2|omni-moderation-latest': {
          status: 'error',
          message: 'El proveedor ya no ofrece este modelo',
        },
      });
      fixture.detectChanges();

      expect(text(host)).toContain('320');
      expect(text(host)).toContain('El proveedor ya no ofrece este modelo');
    });

    it('hasNothingToTest_untilAModelIsPicked', () => {
      const host = render({ choices: CHOICES });
      card.drawerOpen.set(true);
      fixture.detectChanges();

      expect(text(host)).not.toContain('Probar');
    });

    it('discardsTheDraft', () => {
      render({
        choices: CHOICES,
        saved: { principal: 'p1|openai/gpt-oss-safeguard-20b', backups: [] },
      });

      card.pickPrincipal('p2|omni-moderation-latest');
      card.discard();

      expect(card.principal()).toBe('p1|openai/gpt-oss-safeguard-20b');
      expect(card.dirty()).toBe(false);
    });

    it('closingTheDrawerWithUnsavedChanges_asksFirst', () => {
      render({
        choices: CHOICES,
        saved: { principal: 'p1|openai/gpt-oss-safeguard-20b', backups: [] },
      });
      card.drawerOpen.set(true);
      card.pickPrincipal('p2|omni-moderation-latest');
      fixture.detectChanges();

      // The kit drawer closes itself on X, Esc and the backdrop, then says so.
      card.drawerOpen.set(false);
      card.requestClose();

      expect(card.drawerOpen()).toBe(true);
      expect(card.confirmingDiscard()).toBe(true);
      expect(card.principal()).toBe('p2|omni-moderation-latest');

      card.confirmDiscard();

      expect(card.principal()).toBe('p1|openai/gpt-oss-safeguard-20b');
      expect(card.drawerOpen()).toBe(false);
    });

    it('sendsToLoadAKey_whenThereAreNoClassifiers', () => {
      const host = render({ choices: [CHOICES[2]] });
      card.drawerOpen.set(true);
      fixture.detectChanges();

      expect(selects(host).length).toBe(0);
      expect(text(host)).toContain('Sin clasificadores para elegir');
    });
  });

  describe('moreModelsOfAKey', () => {
    const SOURCES = [{ id: 'p1', name: 'Groq', state: 'idle', found: 0 }];

    it('givenTheEditor_whenThePersonAsksAKeyForItsModels_thenTheCardAsksForThatKeyOnly', () => {
      const host = render({ choices: CHOICES, discoverySources: SOURCES });
      card.drawerOpen.set(true);
      fixture.detectChanges();
      const asked: string[] = [];
      card.discoveryRequested.subscribe(id => asked.push(id));

      const picker = host.querySelector<HTMLSelectElement>('app-model-discovery select')!;
      picker.value = 'p1';
      picker.dispatchEvent(new Event('change'));

      expect(asked).toEqual(['p1']);
    });

    it('givenNoClassifierRegistered_whenTheEditorOpens_thenAKeyCanStillBeAskedForOne', () => {
      const host = render({ choices: [], discoverySources: SOURCES });
      card.drawerOpen.set(true);
      fixture.detectChanges();

      expect(text(host)).toContain('Sin clasificadores para elegir');
      expect(text(host)).toContain('Buscar más modelos en una credencial');
    });

    it('givenAFailedLoad_whenTheEditorOpens_thenNoKeyIsOffered', () => {
      const host = render({ choices: CHOICES, failed: true, discoverySources: SOURCES });
      card.drawerOpen.set(true);
      fixture.detectChanges();

      expect(host.querySelector('app-model-discovery')).toBeNull();
    });
  });
});
