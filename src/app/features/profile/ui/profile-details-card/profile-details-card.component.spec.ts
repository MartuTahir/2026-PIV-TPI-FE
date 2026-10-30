import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  ProfileDetails,
  UpdateProfileDetailsRequest,
} from '../../data-access/profile-details.models';
import { ProfileDetailsCardComponent } from './profile-details-card.component';

const FILLED: ProfileDetails = {
  country: 'AR',
  city: 'Córdoba',
  timeZone: 'America/Argentina/Cordoba',
  description: 'Estudiante de la TUP',
  emailVisibleToCourse: true,
  firstAccessAt: null,
  lastAccessAt: null,
  workplace: 'Mercado Libre',
  socialLinks: ['https://linkedin.com/in/ana-gomez', 'https://ana.dev/proyectos'],
};

/** Same profile from Uruguay: outside Argentina the city is typed by hand, not picked from a list. */
const ABROAD: ProfileDetails = { ...FILLED, country: 'UY', city: 'Montevideo' };

const NEVER_SET: ProfileDetails = {
  country: null,
  city: null,
  timeZone: null,
  description: null,
  emailVisibleToCourse: false,
  firstAccessAt: null,
  lastAccessAt: null,
  workplace: null,
  socialLinks: [],
};

describe('ProfileDetailsCardComponent', () => {
  let fixture: ComponentFixture<ProfileDetailsCardComponent>;

  function setUp(details: ProfileDetails, editing = false): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ProfileDetailsCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ProfileDetailsCardComponent);
    fixture.componentRef.setInput('details', details);
    fixture.componentRef.setInput('editing', editing);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Types into a real field, like a person would, so the OnPush card re-renders. */
  function typeInto(root: HTMLElement, selector: string, value: string): void {
    const field = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
    if (!field) throw new Error(`No field matches "${selector}"`);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function buttonByText(root: HTMLElement, text: string): HTMLElement {
    const found = Array.from(root.querySelectorAll('generic-button')).find(button =>
      button.textContent?.includes(text),
    );
    if (!found) throw new Error(`No button with text "${text}"`);
    return found as HTMLElement;
  }

  describe('read view', () => {
    it('shows every stored field with a readable label', () => {
      const root = setUp(FILLED);
      const text = root.textContent ?? '';

      expect(text).toContain('Datos del perfil');
      expect(text).toContain('Argentina');
      expect(text).toContain('Córdoba');
      // The zone reads with its GMT offset and a name, not as the raw IANA id.
      expect(text).toContain('GMT-03:00 · Argentina');
      expect(text).not.toContain('America/Argentina/Cordoba');
      expect(text).toContain('Mercado Libre');
      expect(text).toContain('LinkedIn');
      expect(text).toContain('linkedin.com/in/ana-gomez');
      expect(text).toContain('Sitio web');
      expect(text).toContain('ana.dev/proyectos');
      expect(text).toContain('GitHub');
      expect(text).toContain('Instagram');
      expect(text).not.toContain('https://');
      // The description is part of the answer but not shown yet (task #4489).
      expect(text).not.toContain('Estudiante de la TUP');
      expect(text).not.toContain('Descripción');
      expect(text).toContain('Mostrar mi email');
      expect(text).toContain('Sí');
    });

    it('shows "Sin especificar" for a profile that was never filled, without failing', () => {
      const root = setUp(NEVER_SET);

      const rows = Array.from(root.querySelectorAll('dd')).map(dd => dd.textContent?.trim());
      expect(rows).toEqual([
        'Sin especificar',
        'Sin especificar',
        'Sin especificar',
        'Sin especificar',
        'No',
      ]);
      expect(root.querySelectorAll('.social-link-empty').length).toBe(4);
      expect(
        Array.from(root.querySelectorAll('.social-name')).map(name => name.textContent?.trim()),
      ).toEqual(['GitHub', 'LinkedIn', 'Sitio web', 'Instagram']);
      expect(root.querySelectorAll('.social-visible')[0]?.textContent?.trim()).toBe(
        'Sin especificar',
      );
      expect(root.textContent).toContain('LinkedIn');
      expect(root.textContent).toContain('GitHub');
      expect(root.textContent).toContain('Instagram');
      expect(root.textContent).toContain('Sitio web');
    });

    it('treats a blank city (cleared by the user) as not specified', () => {
      const root = setUp({ ...FILLED, city: '' });

      expect(root.textContent).toContain('Sin especificar');
    });

    it('shows the time zone alone, without the current time next to it', () => {
      const root = setUp(FILLED);

      expect(root.textContent).toContain('GMT-03:00 · Argentina');
      expect(root.textContent).not.toMatch(/ahora son las/);
      expect(root.querySelector('.extra')).toBeNull();
    });

    it('asks to edit when the button is pressed', () => {
      const root = setUp(FILLED);
      let requested = false;
      fixture.componentInstance.editRequested.subscribe(() => (requested = true));

      buttonByText(root, 'Editar datos').click();

      expect(requested).toBe(true);
    });
  });

  describe('edit view', () => {
    it('shows the form instead of the read view', () => {
      const root = setUp(FILLED, true);

      expect(root.querySelector('form')).toBeTruthy();
      expect(root.querySelector('dl')).toBeFalsy();
      expect(root.textContent).toContain('Guardar cambios');
      expect(root.textContent).toContain('Cancelar');
    });

    it('puts Cancelar before Guardar cambios in one row, so Guardar stays at the right edge', () => {
      const root = setUp(FILLED, true);

      const labels = Array.from(root.querySelectorAll('.actions generic-button')).map(button =>
        button.textContent?.trim(),
      );

      expect(labels).toEqual(['Cancelar', 'Guardar cambios']);
    });

    it('discards the edits when Cancelar is pressed: its native button must not submit the form', () => {
      const root = setUp(ABROAD, true);
      const saved: UpdateProfileDetailsRequest[] = [];
      let cancelled = false;
      fixture.componentInstance.saved.subscribe(body => saved.push(body));
      fixture.componentInstance.cancelled.subscribe(() => (cancelled = true));
      typeInto(root, '#profile-city', 'Rosario');

      const nativeButton = buttonByText(root, 'Cancelar').querySelector('button');
      expect(nativeButton?.getAttribute('type')).toBe('button');
      nativeButton?.click();

      expect(cancelled).toBe(true);
      expect(saved).toEqual([]);
    });

    it('closes without a request when nothing changed', () => {
      setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      let cancelled = false;
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));
      fixture.componentInstance.cancelled.subscribe(() => (cancelled = true));

      (fixture.nativeElement as HTMLElement)
        .querySelector('form')
        ?.dispatchEvent(new Event('submit'));

      expect(emitted).toEqual([]);
      expect(cancelled).toBe(true);
    });

    it('emits only what changed', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

      form.controls.city.setValue('  Villa   María ');
      form.controls.emailVisibleToCourse.setValue(false);
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(emitted).toEqual([{ city: 'Villa María', emailVisibleToCourse: false }]);
    });

    /** The kit's select at that position: 0 is the country, 1 the time zone. */
    function kitSelect(root: HTMLElement, index: number): HTMLElement {
      const select = root.querySelectorAll<HTMLElement>('generic-select')[index];
      if (!select) throw new Error(`No kit select at ${index}`);
      return select;
    }

    /** Opens the listbox of a kit select and picks the option that contains the text. */
    function pick(root: HTMLElement, index: number, text: string): void {
      const select = kitSelect(root, index);
      select.querySelector<HTMLElement>('button')?.click();
      fixture.detectChanges();
      const option = Array.from(select.querySelectorAll<HTMLElement>('[role="option"]')).find(
        candidate => candidate.textContent?.includes(text),
      );
      if (!option) throw new Error(`No option with "${text}"`);
      option.click();
      fixture.detectChanges();
    }

    it('offers the short list of zones, each with its GMT offset', () => {
      const root = setUp(ABROAD, true);
      const zone = kitSelect(root, 1);

      zone.querySelector<HTMLElement>('button')?.click();
      fixture.detectChanges();

      const all = Array.from(zone.querySelectorAll('[role="option"]')).map(
        option => option.textContent?.trim() ?? '',
      );
      // The first entry is the empty "Elegí una zona horaria" placeholder.
      expect(all[0]).toBe('Elegí una zona horaria');
      const labels = all.slice(1);
      expect(labels.length).toBe(34);
      expect(labels[0]).toMatch(/^GMT-03:00 · Argentina$/);
      // Chile changes its offset with daylight saving time, so only the shape is fixed.
      expect(labels.some(label => /^GMT-0[34]:00 · Chile$/.test(label))).toBe(true);
      // Only the country after the offset: no IANA path in any option.
      expect(labels.every(label => /^GMT[+-]\d{2}:\d{2} · [^/]+$/.test(label))).toBe(true);
    });

    it('shows a saved Argentine zone as Argentina and keeps it when something else is saved', () => {
      const root = setUp({ ...ABROAD, timeZone: 'America/Argentina/Buenos_Aires' }, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

      const trigger = kitSelect(root, 1).querySelector('button')?.textContent ?? '';
      expect(trigger).toContain('GMT-03:00 · Argentina');
      expect(trigger).not.toContain('America');

      form.controls.city.setValue('Rosario');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      // The stored id is untouched: only the city goes in the update.
      expect(emitted).toEqual([{ city: 'Rosario' }]);
    });

    it('saves the zone picked in the kit select', () => {
      const root = setUp(ABROAD, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      pick(root, 1, 'Perú');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(emitted).toEqual([{ timeZone: 'America/Lima' }]);
    });

    it('marks the field the user picked in the kit select as edited and touched', () => {
      const root = setUp(ABROAD, true);
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;
      expect(form.controls.timeZone.dirty).toBe(false);
      expect(form.controls.timeZone.touched).toBe(false);

      pick(root, 1, 'Perú');

      expect(form.controls.timeZone.dirty).toBe(true);
      expect(form.controls.timeZone.touched).toBe(true);
      expect(form.controls.country.dirty).toBe(false);
    });

    it('leaves the field pristine when the select re-emits the value it already holds', () => {
      const root = setUp(ABROAD, true);
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

      // Argentina is the stored zone: picking it again is not an edit.
      pick(root, 1, 'Argentina');

      expect(form.controls.timeZone.dirty).toBe(false);
      expect(form.controls.timeZone.value).toBe('America/Argentina/Cordoba');
    });

    it('marks the field touched when focus leaves the select, not when it moves inside it', () => {
      const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      const root = setUp(ABROAD, true);
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;
      const select = kitSelect(root, 1);
      const trigger = select.querySelector('button') as HTMLElement;

      // From the trigger to something inside the same select (its listbox): still in it.
      select.dispatchEvent(new FocusEvent('focusout', { relatedTarget: trigger, bubbles: true }));
      expect(form.controls.timeZone.touched).toBe(false);

      // To nothing, or to another field: it left.
      select.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null, bubbles: true }));
      expect(form.controls.timeZone.touched).toBe(true);
      expect(form.controls.country.touched).toBe(false);
      hasFocus.mockRestore();
    });

    it('does not mark the field touched when the window loses focus (alt-tab)', () => {
      const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
      const root = setUp(FILLED, true);
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

      // The browser fires focusout with no related target, but the focus never left the select.
      kitSelect(root, 1).dispatchEvent(
        new FocusEvent('focusout', { relatedTarget: null, bubbles: true }),
      );

      expect(form.controls.timeZone.touched).toBe(false);
      hasFocus.mockRestore();
    });

    it('still draws the classes the card restyles, and a combobox trigger to focus', () => {
      // These are the kit's internals the card's `.kit-select` rules reach (ui-kit#194): if a kit
      // upgrade renames them the styling would stop applying silently, so this fails instead.
      const root = setUp(FILLED, true);

      for (const select of [kitSelect(root, 0), kitSelect(root, 1)]) {
        expect(select.querySelector('.tpi-field')).not.toBeNull();
        expect(select.querySelector('.tpi-field > label')).not.toBeNull();
        expect(select.querySelector('.tpi-control')).not.toBeNull();
        expect(select.querySelector('.tpi-messages')).not.toBeNull();
        // The focus after a failed save goes to the trigger by its role.
        expect(select.querySelector('[role="combobox"]')).toBe(select.querySelector('button'));
      }
    });

    it('reads the GMT offsets at the date the card is used, not the one it was created at', () => {
      // Chile is on GMT-03:00 in January and GMT-04:00 in July.
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
        const root = setUp({ ...FILLED, timeZone: 'America/Santiago' });
        expect(root.textContent).toContain('GMT-03:00 · Chile');

        // A tab left open across the change: the next time the editor opens it reads the new date.
        vi.setSystemTime(new Date('2026-07-15T12:00:00Z'));
        fixture.componentRef.setInput('editing', true);
        fixture.detectChanges();
        fixture.componentRef.setInput('editing', false);
        fixture.detectChanges();

        expect(root.textContent).toContain('GMT-04:00 · Chile');
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows a country code that is not an ISO one as it is, like the public profile', () => {
      const root = setUp({ ...FILLED, country: 'zz' });

      expect(root.textContent).toContain('zz');
    });

    it('names the countries in the language of the page, in the list and in the read view', () => {
      TestBed.configureTestingModule({
        imports: [ProfileDetailsCardComponent],
        providers: [provideEnglishI18n()],
      });
      fixture = TestBed.createComponent(ProfileDetailsCardComponent);
      fixture.componentRef.setInput('details', { ...FILLED, country: 'BR' });
      fixture.componentRef.setInput('editing', false);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('Brazil');
      expect(root.textContent).not.toContain('Brasil');

      fixture.componentRef.setInput('editing', true);
      fixture.detectChanges();
      const country = kitSelect(root, 0);
      country.querySelector<HTMLElement>('button')?.click();
      fixture.detectChanges();
      const names = Array.from(country.querySelectorAll('[role="option"]')).map(option =>
        option.textContent?.trim(),
      );
      expect(names).toContain('Brazil');
      expect(names).not.toContain('Brasil');
    });

    describe('place', () => {
      it('offers the Argentine provinces, named as a province, when the country is Argentina', () => {
        const root = setUp(FILLED, true);

        expect(root.querySelector('#profile-city')).toBeNull();
        const province = kitSelect(root, 1);
        expect(province.textContent).toContain('Provincia');
        expect(province.textContent).not.toContain('Ciudad');
        expect(province.querySelector('button')?.textContent).toContain('Córdoba');
        province.querySelector<HTMLElement>('button')?.click();
        fixture.detectChanges();
        const names = Array.from(province.querySelectorAll('[role="option"]')).map(o =>
          o.textContent?.trim(),
        );
        expect(names).toContain('Tucumán');
        expect(names).toContain('Ciudad Autónoma de Buenos Aires');
        // Provinces only: no city is offered.
        expect(names).not.toContain('Rosario');
        expect(names).not.toContain('Ushuaia');
      });

      it('lists the 24 provinces A to Z, each once', () => {
        const root = setUp(FILLED, true);
        const province = kitSelect(root, 1);
        province.querySelector<HTMLElement>('button')?.click();
        fixture.detectChanges();

        const names = Array.from(province.querySelectorAll('[role="option"]'))
          .map(option => option.textContent?.trim() ?? '')
          .filter(name => name && !name.startsWith('Elegí'));

        expect(names.length).toBe(24);
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
        expect(new Set(names).size).toBe(names.length);
      });

      it('saves the province picked from the list', () => {
        const root = setUp(FILLED, true);
        const emitted: UpdateProfileDetailsRequest[] = [];
        fixture.componentInstance.saved.subscribe(body => emitted.push(body));

        pick(root, 1, 'Mendoza');
        root.querySelector('form')?.dispatchEvent(new Event('submit'));

        expect(emitted).toEqual([{ city: 'Mendoza' }]);
      });

      it('keeps a stored place that is not a province (a city from before), so editing does not hide it', () => {
        const root = setUp({ ...FILLED, city: 'Rosario' }, true);

        expect(kitSelect(root, 1).querySelector('button')?.textContent).toContain('Rosario');
      });

      it('keeps the free-text field, named City, for any other country', () => {
        const root = setUp(ABROAD, true);

        expect(root.querySelector('#profile-city')?.tagName).toBe('INPUT');
        expect(root.querySelector('label[for="profile-city"]')?.textContent).toContain('Ciudad');
      });

      it('clears the place when the country changes to any other one, so it is typed again', () => {
        const root = setUp(FILLED, true);
        const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

        pick(root, 0, 'Uruguay');

        const input = root.querySelector<HTMLInputElement>('#profile-city');
        expect(input?.tagName).toBe('INPUT');
        expect(form.controls.city.value).toBe('');
      });

      it('clears a typed city when the country changes to Argentina, which needs a province', () => {
        const root = setUp(ABROAD, true);
        const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

        pick(root, 0, 'Argentina');

        expect(root.querySelector('#profile-city')).toBeNull();
        expect(form.controls.city.value).toBe('');
      });
    });

    it('shows the stored country in the kit select and saves the one picked', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      expect(kitSelect(root, 0).querySelector('button')?.textContent).toContain('Argentina');
      pick(root, 0, 'Uruguay');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      // The city belonged to the old country, so it is cleared with it.
      expect(emitted).toEqual([{ country: 'UY', city: '' }]);
    });

    it('blocks the submit and explains when the address is not an allowed network', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      typeInto(root, '#profile-linkedin', 'https://translate.google.com/?hl=es');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(root.textContent).toContain(
        'Ingresá un perfil de LinkedIn (linkedin.com/in/usuario).',
      );
      expect(emitted).toEqual([]);
    });

    it('blocks the submit and explains when a LinkedIn address is not a profile', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      typeInto(root, '#profile-linkedin', 'https://linkedin.com/company/acme');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(root.textContent).toContain(
        'Ingresá un perfil de LinkedIn (linkedin.com/in/usuario).',
      );
      expect(emitted).toEqual([]);
    });

    it('blocks the submit and explains when the city contains HTML', () => {
      const root = setUp(ABROAD, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      typeInto(root, '#profile-city', '<script>alert(1)</script>');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(root.textContent).toContain('No se permite código HTML.');
      expect(emitted).toEqual([]);
    });

    it('has no description field: that belongs to task #4489', () => {
      const root = setUp(FILLED, true);

      expect(root.querySelector('textarea')).toBeFalsy();
      expect(root.textContent).not.toContain('Descripción');
    });

    it('locks the selects while the save is in flight', () => {
      TestBed.configureTestingModule({
        imports: [ProfileDetailsCardComponent],
        providers: [provideSpanishI18n()],
      });
      fixture = TestBed.createComponent(ProfileDetailsCardComponent);
      fixture.componentRef.setInput('details', FILLED);
      fixture.componentRef.setInput('editing', true);
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();

      // Country, city (a list in Argentina) and time zone are the kit's selects: their own control locks.
      const controls = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          'generic-select button',
        ),
      );
      expect(controls.length).toBe(3);
      for (const control of controls) {
        expect(control.matches(':disabled')).toBe(true);
      }
    });

    it('shows the error the page gives it', () => {
      TestBed.configureTestingModule({
        imports: [ProfileDetailsCardComponent],
        providers: [provideSpanishI18n()],
      });
      fixture = TestBed.createComponent(ProfileDetailsCardComponent);
      fixture.componentRef.setInput('details', FILLED);
      fixture.componentRef.setInput('editing', true);
      fixture.componentRef.setInput(
        'errorMessage',
        'No pudimos guardar los cambios. Probá de nuevo.',
      );
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'No pudimos guardar los cambios. Probá de nuevo.',
      );
    });

    it('associates a visible label with every field', () => {
      const root = setUp(ABROAD, true);

      const labelOf = (id: string): string | undefined =>
        root.querySelector(`label[for="${id}"]`)?.textContent?.trim();
      expect(labelOf('profile-city')).toBe('Ciudad');
      // Country and time zone are the kit's selects, which draw and link their own label.
      const selectLabels = Array.from(root.querySelectorAll('generic-select label')).map(label =>
        label.textContent?.trim(),
      );
      expect(selectLabels).toEqual(['País', 'Zona horaria']);
      expect(labelOf('profile-linkedin')).toBe('LinkedIn');
      expect(labelOf('profile-github')).toBe('GitHub');
      expect(labelOf('profile-instagram')).toBe('Instagram');
      expect(labelOf('profile-website')).toBe('Sitio web');
      expect(root.querySelector('select')).toBeNull();
      expect(root.querySelector('#profile-city')?.tagName).toBe('INPUT');
    });

    it('marks a valid city as valid, with no description pointing at an error', () => {
      const root = setUp(ABROAD, true);
      const city = root.querySelector('#profile-city');

      expect(city?.hasAttribute('aria-invalid')).toBe(false);
      expect(city?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('ties the city error to its field so screen readers read it', () => {
      const root = setUp(ABROAD, true);

      typeInto(root, '#profile-city', '<b>Córdoba</b>');

      const city = root.querySelector('#profile-city');
      expect(city?.getAttribute('aria-invalid')).toBe('true');
      const errorId = city?.getAttribute('aria-describedby');
      expect(errorId).toBeTruthy();
      expect(root.querySelector(`#${errorId}`)?.textContent?.trim()).toBe(
        'No se permite código HTML.',
      );
    });

    it('announces the city error through an alert region that exists before the error', () => {
      const root = setUp(ABROAD, true);
      // Screen readers only announce content changes inside an existing live region,
      // not a new element that arrives already filled.
      const region = root.querySelector('#profile-city-error');
      expect(region?.getAttribute('role')).toBe('alert');
      expect(region?.textContent?.trim()).toBe('');

      typeInto(root, '#profile-city', '<b>Córdoba</b>');

      expect(root.querySelector('#profile-city-error')).toBe(region);
      expect(region?.textContent?.trim()).toBe('No se permite código HTML.');
    });

    it('keeps the save-error alert region in place and empty until there is an error', () => {
      const root = setUp(FILLED, true);
      const region = root.querySelector('#profile-save-error');
      expect(region?.textContent?.trim()).toBe('');

      fixture.componentRef.setInput('errorMessage', 'Ese país no existe.');
      fixture.detectChanges();

      expect(root.querySelector('#profile-save-error')).toBe(region);
      expect(region?.textContent).toContain('Ese país no existe.');
    });

    it('brings focus back to the form when the save fails, since disabling it dropped focus', () => {
      const root = setUp(FILLED, true);
      document.body.appendChild(root);
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();

      fixture.componentRef.setInput('saving', false);
      fixture.componentRef.setInput('errorMessage', 'No pudimos guardar los cambios.');
      fixture.detectChanges();

      // The country is the first field: focus lands on the button that opens its listbox.
      expect(document.activeElement).toBe(root.querySelector('generic-select button'));
      root.remove();
    });

    it('moves focus to the invalid city when the submit is blocked', () => {
      const root = setUp(ABROAD, true);
      document.body.appendChild(root);

      typeInto(root, '#profile-city', '<b>Córdoba</b>');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(document.activeElement).toBe(root.querySelector('#profile-city'));
      root.remove();
    });

    it('starts from the stored values every time the edit opens', () => {
      setUp(FILLED, true);
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;
      form.controls.city.setValue('Rosario');

      fixture.componentRef.setInput('editing', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('editing', true);
      fixture.detectChanges();

      expect(form.controls.city.value).toBe('Córdoba');
    });
  });
});

/** The slice of the protected form these tests drive. */
interface FormShape {
  controls: {
    country: { value: string; dirty: boolean; touched: boolean };
    timeZone: { value: string; dirty: boolean; touched: boolean };
    city: { value: string; setValue(value: string): void };
    emailVisibleToCourse: { value: boolean; setValue(value: boolean): void };
  };
}
