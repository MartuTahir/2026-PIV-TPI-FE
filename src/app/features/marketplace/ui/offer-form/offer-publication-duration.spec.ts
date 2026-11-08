import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import en from '../../../../../assets/i18n/en.json';
import { provideFakeI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { publicationState } from '../../data-access/offer-publication';
import { togglePayload } from '../../data-access/catalog-manage-update';
import { OfferFormComponent } from './offer-form.component';

const OFFER: CourseCatalogManageOffer = {
  id: 7,
  courseId: 'c-1',
  templateId: 'shield',
  itemType: 'SHIELD',
  customName: 'Shield',
  customDescription: 'Protection',
  coinPrice: 350,
  unitsSold: 0,
  icon: { shape: 1, variant: 'default' },
  active: true,
  publicationDurationMinutes: 90,
  publicationRemainingMinutes: 45,
  configuration: {
    itemType: 'SHIELD',
    charges: 2,
    applicableChallenges: 'ALL',
    usableInExams: true,
  },
};

describe('offer publication duration', () => {
  let fixture: ComponentFixture<OfferFormComponent>;
  let component: OfferFormComponent;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  function load(offer = OFFER): void {
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initialValue', offer);
    fixture.detectChanges();
    component.activeStepId.set('pricing');
    fixture.detectChanges();
  }
  function field(unit: string): HTMLInputElement {
    const element = host().querySelector(`[data-duration="${unit}"] input`);
    if (!(element instanceof HTMLInputElement)) throw new Error(`Missing ${unit} input`);
    return element;
  }
  function insert(unit: string, value: string, kind = 'input'): Event {
    const element = field(unit);
    element.setSelectionRange(0, element.value.length);
    const event =
      kind === 'keydown'
        ? new KeyboardEvent(kind, { key: value, bubbles: true, cancelable: true })
        : kind === 'beforeinput'
          ? new InputEvent(kind, {
              data: value,
              inputType: 'insertText',
              bubbles: true,
              cancelable: true,
            })
          : new Event(kind, { bubbles: true, cancelable: true });
    if (kind === 'paste')
      Object.defineProperty(event, 'clipboardData', { value: { getData: () => value } });
    if (kind === 'input') element.value = value;
    element.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OfferFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-11-30T02:00:00Z'));
    fixture = TestBed.createComponent(OfferFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohortEndDate', '2099-11-30');
    fixture.componentRef.setInput('cohortName', 'Programming');
    load();
  });
  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  it('renders the cohort context inside the duration input row only on pricing', () => {
    for (const step of ['template', 'general', 'mechanics'] as const) {
      component.activeStepId.set(step);
      fixture.detectChanges();
      expect(host().textContent).not.toContain(component.cohortDeadlineText());
    }
    component.activeStepId.set('pricing');
    fixture.detectChanges();
    expect(host().querySelector('.duration-fields legend')?.textContent).not.toContain(
      component.cohortDeadlineText(),
    );
    expect(
      host().querySelector('.duration-row .duration-context .cohort-context')?.textContent,
    ).toBe(component.cohortDeadlineText());
    expect(host().querySelector('.duration-context .duration-preview')).not.toBeNull();
  });

  it('anchors the preview heading above the shared card row without moving the form', () => {
    const editor = host().querySelector('.offer-editor');
    const form = editor?.querySelector('form');
    const preview = editor?.querySelector('app-offer-preview');
    const heading = preview?.querySelector('.preview-heading');
    const content = preview?.querySelector('.preview-content');
    expect(heading?.querySelector('h2')?.textContent).toContain('Vista previa local del ítem');
    expect(content?.querySelector('h2')).toBeNull();
    expect(content?.querySelector('app-market-item-card')).not.toBeNull();
    expect(heading?.nextElementSibling).toBe(content);
    expect(form && getComputedStyle(form).gridRow).toBe('1');
    expect(preview && getComputedStyle(preview).gridRow).toBe('1');
    expect(heading && getComputedStyle(heading).position).toBe('absolute');
    expect(heading && getComputedStyle(heading).bottom).toBe('calc(100% + var(--space-3))');
    const aside = preview?.querySelector('aside');
    expect(aside && getComputedStyle(aside).position).toBe('relative');
  });

  it('keeps a persistent polite duration notice empty until an insertion is rejected', () => {
    const help = host().querySelector('[data-duration-notice]');
    expect(help?.classList.contains('sr-only')).toBe(false);
    expect(help?.getAttribute('aria-live')).toBe('polite');
    expect(help?.getAttribute('role')).toBe('status');
    expect(help?.textContent?.trim()).toBe('');
    expect(host().querySelectorAll('[data-duration] .tpi-hint').length).toBe(0);
    insert('hours', '24');
    expect(help?.textContent?.trim()).toBe(component.durationNotice());
    expect(component.durationNotice()).not.toBe('');
    insert('hours', '2');
    expect(host().querySelector('[data-duration-notice]')).toBe(help);
    expect(help?.textContent?.trim()).toBe('');
  });

  it('keeps one supported restart group with the key facts in option labels', () => {
    component.customName.set('Changed');
    fixture.detectChanges();
    expect(host().querySelectorAll('.restart-card generic-radio-group').length).toBe(1);
    expect(
      host().querySelectorAll('generic-radio-group input[name="restartPublication"]').length,
    ).toBe(2);
    expect(component.restartOptions()[0].label).toContain('0 d 0 h 45 min');
    expect(component.restartOptions()[1].label).toContain('vencería');
    expect(component.restartOptions().every(option => !option.description)).toBe(true);
  });

  it('renders protected stock below the preview in the right column and outside pricing', () => {
    load({ ...OFFER, unitsSold: 2 });
    const aside = host().querySelector('app-offer-preview aside');
    const card = aside?.querySelector('app-market-item-card');
    const callout = aside?.querySelector('generic-callout');
    expect(card).toBeTruthy();
    expect(callout?.textContent).toContain('Stock mínimo protegido');
    expect(callout?.textContent).toContain('2');
    expect(callout?.getAttribute('tone')).toBe('info');
    expect(
      card &&
        callout &&
        !!(card.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(host().querySelector('.pricing-pane generic-callout')).toBeNull();
    load({ ...OFFER, unitsSold: 2, active: false });
    expect(aside?.querySelector('generic-callout')?.textContent).toContain(
      'Stock mínimo protegido',
    );
    expect(host().querySelector('.pricing-pane generic-callout')?.textContent).toContain('Pausada');
    load();
    expect(aside?.querySelector('generic-callout')).toBeNull();
  });

  it('renders only the highest priority pricing callout when states overlap', () => {
    load({ ...OFFER, unitsSold: 2 });
    const callouts = (): NodeListOf<Element> =>
      host().querySelectorAll('.pricing-pane generic-callout');
    expect(callouts().length).toBe(0);
    load({ ...OFFER, active: false, unitsSold: 2 });
    expect(callouts().length).toBe(1);
    expect(callouts()[0]?.textContent).toContain('Pausada');
    insert('minutes', '31');
    expect(callouts().length).toBe(1);
    expect(callouts()[0]?.textContent).toContain('Se descarta el saldo actual');
    component.durationSubmitError.set(true);
    fixture.detectChanges();
    expect(callouts().length).toBe(1);
    expect(callouts()[0]?.textContent).toContain('Revisá la duración');
    fixture.componentRef.setInput('cohortEndDate', '2026-01-01');
    fixture.detectChanges();
    expect(callouts().length).toBe(1);
    expect(callouts()[0]?.textContent).toContain('La cohorte está por finalizar');
    load({ ...OFFER, unitsSold: 2, publicationExpiredAt: '2026-01-01T00:00:00' });
    expect(callouts().length).toBe(1);
    expect(callouts()[0]?.textContent).toContain('Publicación vencida');
  });

  it('updates the cohort countdown every thirty seconds and blocks a stale duration on submit', () => {
    fixture.componentRef.setInput('cohortEndDate', '2026-11-30');
    component.publicationDays.set('1');
    component.publicationHours.set('0');
    component.publicationMinutes.set('0');
    fixture.detectChanges();
    expect(component.remainingMinutes()).toBe(1500);
    vi.advanceTimersByTime(30000);
    fixture.detectChanges();
    expect(component.remainingMinutes()).toBe(1499);
    vi.setSystemTime(new Date('2026-12-01T02:30:00Z'));
    const requests: unknown[] = [];
    component.formSubmit.subscribe(value => requests.push(value));
    component.activeStepId.set('mechanics');
    component.onNext(new Event('submit'));
    fixture.detectChanges();
    expect(requests).toEqual([]);
    expect(component.publicationDuration()).toBe(1440);
    expect(component.durationSubmitError()).toBe(true);
  });

  it('prefills the three inputs and always sends duration in edit saves', () => {
    expect(field('days').value).toBe('0');
    expect(field('hours').value).toBe('1');
    expect(field('minutes').value).toBe('30');
    expect(component.buildUpdateRequest().publicationDurationMinutes).toBe(90);
    expect(component.buildUpdateRequest().restartPublication).toBeUndefined();
  });
  it('saves a name-only edit keeping a balance when its configured duration exceeds the cohort', () => {
    fixture.componentRef.setInput('cohortEndDate', '2026-12-01');
    load({ ...OFFER, publicationDurationMinutes: 7200, publicationRemainingMinutes: 1440 });
    component.customName.set('Changed');
    fixture.detectChanges();
    expect(component.publicationDurationRawError()).toBe('');
    const requests: unknown[] = [];
    component.formSubmit.subscribe(value => requests.push(value));
    component.activeStepId.set('mechanics');
    component.onNext(new Event('submit'));
    expect(requests).toEqual([
      {
        customName: 'Changed',
        customDescription: 'Protection',
        coinPrice: 350,
        publicationDurationMinutes: 7200,
        active: true,
        iconShape: 1,
        iconVariant: 'default',
      },
    ]);
    expect(component.buildUpdateRequest().restartPublication).toBeUndefined();
  });
  for (const kind of ['keydown', 'beforeinput', 'paste', 'input']) {
    it(`accepts ${kind} replacement restoring the unchanged configured duration above the cohort limit`, () => {
      fixture.componentRef.setInput('cohortEndDate', '2026-12-01');
      load({ ...OFFER, publicationDurationMinutes: 7200, publicationRemainingMinutes: 1440 });
      expect(insert('days', '5', kind).defaultPrevented).toBe(false);
      expect(field('days').value).toBe('5');
      expect(component.durationNotice()).toBe('');
    });
  }
  it('requires an over-cohort configured duration to fit only when restarting or changing it', () => {
    fixture.componentRef.setInput('cohortEndDate', '2026-12-01');
    load({ ...OFFER, publicationDurationMinutes: 7200, publicationRemainingMinutes: 1440 });
    component.customName.set('Changed');
    fixture.detectChanges();
    const radios = host().querySelectorAll<HTMLInputElement>('generic-radio-group input');
    radios[1].click();
    fixture.detectChanges();
    expect(component.publicationDurationRawError()).not.toBe('');
    const requests: unknown[] = [];
    component.formSubmit.subscribe(value => requests.push(value));
    component.activeStepId.set('mechanics');
    component.onNext(new Event('submit'));
    expect(requests).toEqual([]);
    fixture.detectChanges();
    host().querySelectorAll<HTMLInputElement>('generic-radio-group input')[0].click();
    fixture.detectChanges();
    expect(component.publicationDurationRawError()).toBe('');
    expect(insert('days', '4', 'paste').defaultPrevented).toBe(true);
    expect(field('days').value).toBe('5');
    component.publicationDays.set('4');
    expect(component.publicationDurationRawError()).not.toBe('');
    fixture.componentRef.setInput('mode', 'create');
    component.publicationDays.set('5');
    fixture.detectChanges();
    expect(component.publicationDurationRawError()).not.toBe('');
  });
  it('formats the paused balance in days hours and minutes', () => {
    load({ ...OFFER, active: false, publicationRemainingMinutes: 1690 });
    expect(host().textContent).toContain('Pausada · saldo 1 d 4 h 10 min.');
  });
  for (const kind of ['keydown', 'beforeinput', 'paste', 'input']) {
    it(`explains the field range and retained previous value after rejected ${kind}`, () => {
      load({ ...OFFER, publicationDurationMinutes: 720 });
      const invalid = kind === 'keydown' ? 'x' : '24';
      insert('hours', invalid, kind);
      const notice = component.durationNotice();
      expect(notice).toContain('Horas');
      expect(notice).toContain(kind === 'keydown' ? 'enteros' : '0 a 23');
      expect(notice).toContain('Se mantuvo el valor anterior (12).');
      expect(field('hours').value).toBe('12');
      expect(host().querySelector('[data-duration-notice]')?.textContent).toContain(notice);
    });
  }
  it('names the remaining cohort time and the kept value after an over-cutoff paste', () => {
    fixture.componentRef.setInput('cohortEndDate', '2026-12-01');
    load({ ...OFFER, publicationDurationMinutes: 2880 });
    insert('days', '3', 'paste');
    expect(component.durationNotice()).toContain('Días');
    expect(component.durationNotice()).toContain('2 d 1 h 0 min');
    expect(component.durationNotice()).toContain('Se mantuvo el valor anterior (2).');
  });
  it('names an empty previous value when rejecting a non-whole paste', () => {
    insert('minutes', '');
    insert('minutes', '1,5', 'paste');
    expect(component.durationNotice()).toContain('Minutos');
    expect(component.durationNotice()).toContain('enteros');
    expect(component.durationNotice()).toContain('Se mantuvo el valor anterior (vacío).');
    expect(field('minutes').value).toBe('');
  });
  for (const [unit, value, kind] of [
    ['hours', 'x', 'keydown'],
    ['minutes', '1,5', 'paste'],
    ['hours', '24', 'input'],
    ['minutes', '60', 'beforeinput'],
    ['days', '99999999', 'input'],
  ]) {
    it(`rejects ${kind} ${value} in ${unit}, retaining and announcing the previous value`, () => {
      const previous = field(unit).value;
      const event = insert(unit, value, kind);
      if (kind !== 'input') expect(event.defaultPrevented).toBe(true);
      expect(field(unit).value).toBe(previous);
      expect(
        host().querySelector('[data-duration-notice][aria-live="polite"]')?.textContent?.trim(),
      ).not.toBe('');
      expect(host().textContent).toContain(component.durationNotice());
    });
  }
  for (const [unit, value, kind] of [
    ['days', '-', 'keydown'],
    ['days', 'abc', 'paste'],
    ['days', '999999', 'input'],
    ['hours', '25', 'input'],
    ['minutes', '61', 'input'],
  ]) {
    it(`rejects the ${unit} value ${value} of the error sheet, keeping the previous one`, () => {
      const previous = field(unit).value;
      const event = insert(unit, value, kind);
      if (kind !== 'input') expect(event.defaultPrevented).toBe(true);
      expect(field(unit).value).toBe(previous);
      expect(
        host().querySelector('[data-duration-notice][aria-live="polite"]')?.textContent?.trim(),
      ).not.toBe('');
    });
  }

  it('allows selection replacement, navigation and deletion', () => {
    expect(insert('hours', '2', 'keydown').defaultPrevented).toBe(false);
    expect(insert('hours', 'ArrowLeft', 'keydown').defaultPrevented).toBe(false);
    expect(insert('hours', 'Backspace', 'keydown').defaultPrevented).toBe(false);
    insert('hours', '2');
    expect(field('hours').value).toBe('2');
  });
  it('treats empty fields as zero without rendering duration preview text', () => {
    insert('hours', '');
    insert('minutes', '');
    insert('days', '');
    expect(component.buildUpdateRequest().publicationDurationMinutes).toBe(0);
    expect(component.durationPreview()).toContain('hasta el fin de la cohorte');
    expect(host().querySelector('.duration-preview')?.textContent).toContain(
      'hasta el fin de la cohorte',
    );
    expect(host().querySelector('generic-radio-group')).toBeNull();
  });
  it('previews active and inactive durations', () => {
    expect(host().textContent).toContain('Si la publicás ahora');
    component.active.set(false);
    fixture.detectChanges();
    expect(host().textContent).toContain('El plazo empieza a correr solo cuando la actives');
  });
  it('asks inline only for real edits with unchanged own duration and sends restart only for yes', () => {
    expect(host().querySelector('generic-radio-group')).toBeNull();
    component.customName.set('Changed');
    fixture.detectChanges();
    const radios = host().querySelectorAll<HTMLInputElement>('generic-radio-group input');
    expect(radios.length).toBe(2);
    expect(radios[0].checked).toBe(true);
    radios[1].click();
    fixture.detectChanges();
    expect(component.buildUpdateRequest().restartPublication).toBe(true);
    radios[0].click();
    fixture.detectChanges();
    expect(component.buildUpdateRequest().restartPublication).toBeUndefined();
    insert('minutes', '31');
    expect(host().querySelector('generic-radio-group')).toBeNull();
    expect(host().textContent).toContain('Se descarta el saldo actual');
    expect(component.buildUpdateRequest().restartPublication).toBeUndefined();
  });
  it('never asks a restart question for legacy or cohort-only offers', () => {
    load({
      ...OFFER,
      publicationDurationMinutes: undefined,
      publicationExpiresAt: '2099-11-01T00:00:00',
    });
    component.customName.set('Changed');
    fixture.detectChanges();
    expect(field('minutes').value).toBe('');
    expect(host().querySelector('generic-radio-group')).toBeNull();
    expect(component.buildUpdateRequest().publicationDurationMinutes).toBe(0);
  });
  it('shows paused balance and disables expired offers including cohort expiry', () => {
    load({ ...OFFER, active: false });
    expect(host().textContent).toContain('Pausada');
    expect(host().textContent).toContain('45');
    load({ ...OFFER, active: false, publicationExpiredAt: '2026-01-01T00:00:00' });
    expect(field('days').disabled).toBe(true);
    expect(host().querySelector('generic-radio-group')).toBeNull();
    expect(
      publicationState({ ...OFFER, active: false, publicationExpiredAt: '2026-01-01T00:00:00' }),
    ).toBe('EXPIRED');
    expect(togglePayload(OFFER, false).publicationDurationMinutes).toBeUndefined();
  });
  it('disables duration under one minute and revalidates on submit', () => {
    fixture.componentRef.setInput('cohortEndDate', '2026-01-01');
    fixture.detectChanges();
    expect(field('minutes').disabled).toBe(true);
    const requests: unknown[] = [];
    component.formSubmit.subscribe(value => requests.push(value));
    component.activeStepId.set('mechanics');
    component.onNext(new Event('submit'));
    fixture.detectChanges();
    expect(requests).toEqual([]);
    expect(component.durationSubmitError()).toBe(true);
  });
  it('blocks submission until the cohort deadline is known even with no own duration', () => {
    fixture.componentRef.setInput('cohortEndDate', null);
    component.publicationDays.set('');
    component.publicationHours.set('');
    component.publicationMinutes.set('');
    const requests: unknown[] = [];
    component.formSubmit.subscribe(value => requests.push(value));
    component.activeStepId.set('mechanics');
    component.onNext(new Event('submit'));
    fixture.detectChanges();
    expect(requests).toEqual([]);
    expect(component.durationSubmitError()).toBe(true);
    expect(field('minutes').disabled).toBe(true);
  });
  it('removes restart and disables inputs when the offer expires while open', () => {
    load({ ...OFFER, publicationExpiresAt: '2026-11-30T02:01:00Z' });
    component.customName.set('Changed');
    fixture.detectChanges();
    expect(host().querySelector('generic-radio-group')).not.toBeNull();
    vi.advanceTimersByTime(60000);
    fixture.detectChanges();
    expect(field('minutes').disabled).toBe(true);
    expect(host().querySelector('generic-radio-group')).toBeNull();
    expect(component.buildUpdateRequest().active).toBeUndefined();
  });
  it('explains that changing a paused duration starts on activation', () => {
    load({ ...OFFER, active: false });
    insert('minutes', '31');
    expect(host().textContent).toContain('Se descarta el saldo actual');
    expect(host().textContent).toContain('Correrá desde que la actives');
    expect(component.buildUpdateRequest().restartPublication).toBeUndefined();
  });
  it('describes the cohort deadline when removing an own duration', () => {
    insert('hours', '');
    insert('minutes', '');
    expect(component.durationChangeWarning()).toContain('hasta el fin de la cohorte');
    expect(component.durationChangeWarning()).toContain('23:59');
    expect(component.durationChangeWarning()).not.toContain('Corre desde que guardes');
    expect(component.buildUpdateRequest().publicationDurationMinutes).toBe(0);
  });
  it('publishes inactive with duration in the create payload', () => {
    component.active.set(false);
    expect(component.buildPublishRequest()?.active).toBe(false);
    expect(component.buildPublishRequest()?.publicationDurationMinutes).toBe(90);
    expect('publicationTtlMinutes' in component.buildPublishRequest()).toBe(false);
  });
});

describe('offer duration English feedback', () => {
  it('formats paused balance and explains the retained empty value in English', async () => {
    await TestBed.configureTestingModule({
      imports: [OfferFormComponent],
      providers: [
        provideFakeI18n(
          Object.fromEntries(
            Object.entries(en.marketplace.offerForm.duration).map(([key, value]) => [
              `marketplace.offerForm.duration.${key}`,
              value,
            ]),
          ),
        ),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(OfferFormComponent);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initialValue', {
      ...OFFER,
      active: false,
      publicationDurationMinutes: undefined,
      publicationRemainingMinutes: 1690,
    });
    fixture.componentRef.setInput('cohortEndDate', '2099-11-30');
    fixture.detectChanges();
    fixture.componentInstance.activeStepId.set('pricing');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Paused · balance 1 d 4 h 10 min.');
    const input = host.querySelector<HTMLInputElement>('[data-duration="hours"] input')!;
    input.value = '24';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(host.textContent).toContain('Hours: Accepts values from 0 to 23.');
    expect(host.textContent).toContain('The previous value was kept (empty).');
    expect(input.value).toBe('');
    fixture.destroy();
  });
});
