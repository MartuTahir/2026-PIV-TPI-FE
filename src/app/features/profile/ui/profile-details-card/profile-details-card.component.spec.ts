import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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
      expect(text).toContain('America/Argentina/Cordoba');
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
      expect(text).toContain('Mostrar mi email a los integrantes del curso');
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

    it('shows the local time next to the time zone', () => {
      const root = setUp(FILLED);

      expect(root.textContent).toMatch(/ahora son las \d{1,2}:\d{2}/);
    });

    it('shows the activity inside the card, with relative dates', () => {
      const root = setUp({
        ...FILLED,
        lastAccessAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        firstAccessAt: '2026-03-03T09:15:00Z',
      });
      const text = root.textContent ?? '';

      expect(text).toContain('Actividad de la cuenta');
      expect(text).toContain('Último acceso');
      expect(text).toContain('hace 2 horas');
      expect(text).toContain('Miembro desde');
    });

    it('omits the activity when the user has not signed in yet', () => {
      const root = setUp(FILLED);

      expect(root.textContent).not.toContain('Actividad de la cuenta');
    });

    it('asks to see the access history from the activity block', () => {
      const root = setUp({ ...FILLED, lastAccessAt: new Date().toISOString() });
      let requested = false;
      fixture.componentInstance.historyRequested.subscribe(() => (requested = true));

      buttonByText(root, 'Ver historial de accesos').click();

      expect(requested).toBe(true);
    });

    it('keeps "hace X" current while the card stays open, without a page reload', () => {
      vi.useFakeTimers();
      try {
        const root = setUp({
          ...FILLED,
          lastAccessAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        });
        expect(root.textContent).toContain('hace 2 horas');

        vi.advanceTimersByTime(60 * 60 * 1000);
        fixture.detectChanges();

        expect(root.textContent).toContain('hace 3 horas');
      } finally {
        vi.useRealTimers();
      }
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

    it('keeps showing the activity and "View history" while the form is open', () => {
      const root = setUp(
        { ...FILLED, lastAccessAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString() },
        true,
      );

      expect(root.textContent).toContain('Actividad de la cuenta');
      expect(root.textContent).toContain('hace 2 horas');
      expect(root.textContent).toContain('Ver historial de accesos');
    });

    it('discards the edits when Cancelar is pressed: its native button must not submit the form', () => {
      const root = setUp(FILLED, true);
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
      const root = setUp(FILLED, true);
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

      const selects = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLSelectElement>('select'),
      );
      expect(selects.length).toBe(2);
      for (const select of selects) {
        // Locked through the parent <fieldset disabled>, so check the state, not the attribute.
        expect(select.matches(':disabled')).toBe(true);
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
      const root = setUp(FILLED, true);

      const labelOf = (id: string): string | undefined =>
        root.querySelector(`label[for="${id}"]`)?.textContent?.trim();
      expect(labelOf('profile-country')).toBe('País');
      expect(labelOf('profile-city')).toBe('Ciudad');
      expect(labelOf('profile-time-zone')).toBe('Zona horaria');
      expect(labelOf('profile-linkedin')).toBe('LinkedIn');
      expect(labelOf('profile-github')).toBe('GitHub');
      expect(labelOf('profile-instagram')).toBe('Instagram');
      expect(labelOf('profile-website')).toBe('Sitio web');
      expect(root.querySelector('#profile-country')?.tagName).toBe('SELECT');
      expect(root.querySelector('#profile-city')?.tagName).toBe('INPUT');
      expect(root.querySelector('#profile-time-zone')?.tagName).toBe('SELECT');
    });

    it('marks a valid city as valid, with no description pointing at an error', () => {
      const root = setUp(FILLED, true);
      const city = root.querySelector('#profile-city');

      expect(city?.hasAttribute('aria-invalid')).toBe(false);
      expect(city?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('ties the city error to its field so screen readers read it', () => {
      const root = setUp(FILLED, true);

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
      const root = setUp(FILLED, true);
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

      expect(document.activeElement).toBe(root.querySelector('#profile-country'));
      root.remove();
    });

    it('moves focus to the invalid city when the submit is blocked', () => {
      const root = setUp(FILLED, true);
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
    city: { value: string; setValue(value: string): void };
    emailVisibleToCourse: { value: boolean; setValue(value: boolean): void };
  };
}
