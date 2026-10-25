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
  summary: 'Usa la IA de la plataforma.',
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

  it('onThePlatformItOffersToTurnTheKeyOn_butOnlyOncePickedAModel', () => {
    const host = render({ options: OPTIONS, hasKeys: true });

    expect(host.textContent).toContain('Usa la IA de la plataforma.');
    expect(host.querySelector('generic-select')).not.toBeNull();
    expect(buttons(host)).toEqual(['Usar mi key']);
    expect(host.querySelector('generic-button button')?.hasAttribute('disabled')).toBe(true);

    fixture.componentRef.setInput('picked', 'k1|llama');
    fixture.detectChanges();
    expect(host.querySelector('generic-button button')?.hasAttribute('disabled')).toBe(false);
  });

  it('tellsWhatWasPickedAndTurnedOnOrOff', () => {
    const host = render({ options: OPTIONS, hasKeys: true, picked: 'k1|llama' });
    const events: string[] = [];
    fixture.componentInstance.pick.subscribe(value => events.push(`pick:${value}`));
    fixture.componentInstance.activate.subscribe(() => events.push('activate'));
    fixture.componentInstance.deactivate.subscribe(() => events.push('deactivate'));

    host.querySelector<HTMLButtonElement>('generic-button button')!.click();
    fixture.componentRef.setInput('row', row({ state: 'mine', summary: 'Usa tu key: Mi Groq' }));
    fixture.detectChanges();

    expect(buttons(host)).toEqual(['Usar mi key', 'Dejar de usar mi key']);
    host.querySelectorAll<HTMLButtonElement>('generic-button button')[1].click();
    expect(events).toEqual(['activate', 'deactivate']);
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
    expect(buttons(host)).toContain('Volver a la IA de la plataforma');
  });

  it('listsTheModelsTheCourseRunsWhenTheKeyFails_inOrder', () => {
    const host = render({ fallback: ['Groq A · gpt-oss-120b', 'Claude · haiku'] });

    expect(host.textContent).toContain(
      'Si tu key falla sin llegar a responder, el curso sigue con:',
    );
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

    expect(buttons(host)).toContain('Probar');
    const probe = Array.from(host.querySelectorAll('generic-button')).find(
      button => button.textContent?.trim() === 'Probar',
    ) as HTMLElement;
    probe.click();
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
});
