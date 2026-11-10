import { ComponentFixture, TestBed } from '@angular/core/testing';

import { type GenericSelectOption } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PersonalKeyRow } from '../../data-access/personal-key-row.models';
import { PersonalKeyUseComponent } from './personal-key-use.component';

const OPTIONS: GenericSelectOption[] = [{ value: 'k1|llama', label: 'Mi Groq · llama' }];

const row = (patch: Partial<PersonalKeyRow> = {}): PersonalKeyRow => ({
  use: 'tutor',
  state: 'platform',
  activation: null,
  summary: 'Usa la IA de la organización.',
  failure: '',
  ...patch,
});

describe('PersonalKeyUseComponent', () => {
  let fixture: ComponentFixture<PersonalKeyUseComponent>;

  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [PersonalKeyUseComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(PersonalKeyUseComponent);
    for (const [name, value] of Object.entries({ row: row(), ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll('generic-button')).map(
      button => button.textContent?.trim() ?? '',
    );

  /** The cards that carry the "En uso" tag, by their title: only the real answer has it. */
  const inUse = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll('.opt'))
      .filter(card => card.querySelector('generic-badge'))
      .map(card => card.querySelector('.opt-title')?.textContent?.trim() ?? '');

  const click = (host: HTMLElement, label: string): void =>
    (
      Array.from(host.querySelectorAll('generic-button button')).find(
        button => button.textContent?.trim() === label,
      ) as HTMLButtonElement
    ).click();

  it('onThePlatform_theTagIsOnThePlatform_andMyKeyOffersToTurnOnOnlyOncePickedAModel', () => {
    const host = render({ options: OPTIONS, hasKeys: true });

    expect(inUse(host)).toEqual(['IA de la organización']);
    expect(host.querySelector('generic-select')).not.toBeNull();
    expect(buttons(host)).toEqual(['Usar mi key']);
    expect(host.querySelector('generic-button button')?.hasAttribute('disabled')).toBe(true);

    fixture.componentRef.setInput('picked', 'k1|llama');
    fixture.detectChanges();
    expect(host.querySelector('generic-button button')?.hasAttribute('disabled')).toBe(false);
  });

  it('theTagFollowsWhatTheUseRunsWith_notWhatIsPicked', () => {
    const host = render({ options: OPTIONS, hasKeys: true, picked: 'k1|llama' });

    // A model is picked but nothing was applied yet: the platform still answers.
    expect(inUse(host)).toEqual(['IA de la organización']);

    fixture.componentRef.setInput('row', row({ state: 'mine', summary: 'Usa tu key: Mi Groq' }));
    fixture.componentRef.setInput('current', 'k1|llama');
    fixture.detectChanges();
    expect(inUse(host)).toEqual(['Mi key']);
  });

  it('tellsWhatWasTurnedOnAndOff', () => {
    const host = render({ options: OPTIONS, hasKeys: true, picked: 'k1|llama' });
    const events: string[] = [];
    fixture.componentInstance.activate.subscribe(() => events.push('activate'));
    fixture.componentInstance.deactivate.subscribe(() => events.push('deactivate'));

    click(host, 'Usar mi key');
    fixture.componentRef.setInput('row', row({ state: 'mine', summary: 'Usa tu key: Mi Groq' }));
    fixture.componentRef.setInput('current', 'k1|llama');
    fixture.componentRef.setInput('picked', 'k2|other');
    fixture.detectChanges();

    expect(buttons(host)).toEqual(['Volver a la IA de la organización', 'Cambiar modelo']);
    click(host, 'Volver a la IA de la organización');
    expect(events).toEqual(['activate', 'deactivate']);
  });

  it('whenMyKeyAlreadyRunsWithThePickedModel_thereIsNothingToApply', () => {
    const host = render({
      options: OPTIONS,
      hasKeys: true,
      picked: 'k1|llama',
      current: 'k1|llama',
      row: row({ state: 'mine', summary: 'Usa tu key: Mi Groq' }),
    });

    expect(buttons(host)).toEqual(['Volver a la IA de la organización']);

    fixture.componentRef.setInput('picked', 'k2|other');
    fixture.detectChanges();
    expect(buttons(host)).toEqual(['Volver a la IA de la organización', 'Cambiar modelo']);
  });

  it('showsTheModelThePlatformRuns_orSaysTheAdministrationSetsIt', () => {
    const host = render({ platformModel: 'Groq · llama-3.3-70b-versatile' });
    expect(host.textContent).toContain('Groq · llama-3.3-70b-versatile');

    fixture.componentRef.setInput('platformModel', '');
    fixture.detectChanges();
    expect(host.textContent).toContain('Definido por la administración');
  });

  it('dropsThePlaceholderOnceAModelIsPicked', () => {
    const host = render({ options: OPTIONS, hasKeys: true });
    const select = (): Element | null => host.querySelector('generic-select');

    expect(select()?.textContent).toContain('Elegí un modelo');
    fixture.componentRef.setInput('picked', 'k1|llama');
    fixture.detectChanges();
    expect(select()?.textContent).not.toContain('Elegí un modelo');
  });

  it('withoutKeysSendsToTheKeysBelow_andOffersNoSelector', () => {
    const host = render({ hasKeys: false });

    expect(host.textContent).toContain('Todavía no cargaste una key personal');
    expect(host.textContent).toContain('Cargala en la pestaña Proveedores');
    expect(host.querySelector('generic-select')).toBeNull();
    expect(buttons(host)).toEqual([]);
  });

  it('withKeysButNoChatModelsSaysSo', () => {
    const host = render({ hasKeys: true, options: [] });

    expect(host.textContent).toContain('Tus keys todavía no ofrecen modelos de chat.');
    expect(host.querySelector('generic-select')).toBeNull();
  });

  it('anotherTeachersTutorCanBeTakenBack_andAFailureIsShown', () => {
    const host = render({
      hasKeys: true,
      options: OPTIONS,
      row: row({
        state: 'other',
        summary: 'Usa la key personal de otro docente del curso.',
        failure: 'Tu key falló el 21/10/2026 12:00: tus alumnos siguieron con el tutor.',
      }),
    });

    expect(host.textContent).toContain('Tu key falló el');
    expect(host.textContent).toContain('Usa la key personal de otro docente del curso.');
    expect(inUse(host)).toEqual([]);
    expect(buttons(host)).toContain('Volver a la IA de la organización');
  });

  it('listsTheModelsTheCourseRunsWhenTheKeyFails_inOrder', () => {
    const host = render({
      row: row({ state: 'mine' }),
      fallback: ['Groq A · gpt-oss-120b', 'Claude · haiku'],
    });

    expect(host.textContent).toContain('Si tu key falla, se usan las de la administración');
    expect(Array.from(host.querySelectorAll('.chain li')).map(item => item.textContent)).toEqual([
      'Groq A · gpt-oss-120b',
      'Claude · haiku',
    ]);
  });

  it('showsNoChainWhenThereIsNoFallback', () => {
    const host = render({});

    expect(host.querySelector('.chain')).toBeNull();
  });

  it('saysWhyThereAreNoModelsWithTheMessageItIsGiven', () => {
    const host = render({
      hasKeys: true,
      options: [],
      noModelsKey: 'courses.aiSettings.personal.noRecommendedModels',
    });

    expect(host.textContent).toContain('solo sirven los modelos recomendados');
  });

  it('offersToTryASuspendedKey_andOnlyThen', () => {
    const suspended = row({
      state: 'mine',
      activation: {
        function: 'tutor',
        ownerUserId: 'me',
        mine: true,
        status: 'SUSPENDED',
        updatedAt: '2026-10-24T10:00:00Z',
      },
    });
    const host = render({ row: suspended });
    let probed = 0;
    fixture.componentInstance.probe.subscribe(() => probed++);

    expect(inUse(host)).toEqual([]);
    expect(host.querySelector('.state')?.classList.contains('visually-hidden')).toBe(false);
    expect(buttons(host)).toContain('Probar');
    click(host, 'Probar');
    expect(probed).toBe(1);
  });

  it('showsASkeletonInsteadOfSayingThereAreNoModelsWhileTheyAreStillPending', () => {
    const host = render({ hasKeys: true, options: [], modelsPending: true });

    const loading = host.querySelector('.models-loading');
    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    expect(loading?.getAttribute('aria-busy')).toBe('true');
    expect(loading?.getAttribute('role')).toBe('status');
    expect(loading?.getAttribute('aria-label')).toBe('Cargando los modelos de tus keys…');
    expect(host.textContent).not.toContain('Tus keys todavía no ofrecen modelos');
  });

  it('doesNotOfferToTryAKeyThatIsNotSuspended', () => {
    const host = render({ row: row({ state: 'mine' }) });

    expect(buttons(host)).not.toContain('Probar');
  });
  it('goingBackToThePlatformStaysQuietWhileAnotherButtonAsksForAChange', () => {
    const host = render({
      options: OPTIONS,
      hasKeys: true,
      picked: 'k2|other',
      current: 'k1|llama',
      row: row({ state: 'mine', summary: 'Usa tu key: Mi Groq' }),
    });
    const variants = (): (string | undefined)[] =>
      Array.from(host.querySelectorAll('generic-button')).map(
        button => button.getAttribute('ng-reflect-variant') ?? undefined,
      );

    // Cambiar modelo is the call to action: the way back is not a second one.
    expect(buttons(host)).toEqual(['Volver a la IA de la organización', 'Cambiar modelo']);
    expect(fixture.componentInstance.showApply()).toBe(true);
    expect(variants().length).toBe(2);

    fixture.componentRef.setInput('picked', 'k1|llama');
    fixture.componentRef.setInput('current', 'k1|llama');
    fixture.detectChanges();
    expect(fixture.componentInstance.showApply()).toBe(false);
  });
});
