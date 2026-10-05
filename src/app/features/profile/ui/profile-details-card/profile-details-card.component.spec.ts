import { ComponentFixture, TestBed } from '@angular/core/testing';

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
};

const NEVER_SET: ProfileDetails = {
  country: null,
  city: null,
  timeZone: null,
  description: null,
  emailVisibleToCourse: false,
  firstAccessAt: null,
  lastAccessAt: null,
};

describe('ProfileDetailsCardComponent', () => {
  let fixture: ComponentFixture<ProfileDetailsCardComponent>;

  function setUp(details: ProfileDetails, editing = false): HTMLElement {
    TestBed.configureTestingModule({ imports: [ProfileDetailsCardComponent] });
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
      expect(text).toContain('Estudiante de la TUP');
      expect(text).toContain('Email visible para el curso');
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
    });

    it('treats a blank city (cleared by the user) as not specified', () => {
      const root = setUp({ ...FILLED, city: '' });

      expect(root.textContent).toContain('Sin especificar');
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

    it('blocks the submit and explains when the city contains HTML', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      typeInto(root, 'generic-input input', '<script>alert(1)</script>');
      root.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(root.textContent).toContain('No se permite código HTML.');
      expect(emitted).toEqual([]);
    });

    it('blocks the submit when the description is longer than 250 once normalized', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));

      typeInto(root, 'generic-textarea textarea', 'a'.repeat(251));
      root.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(root.textContent).toContain('Máximo 250 caracteres.');
      expect(emitted).toEqual([]);
    });

    it('accepts a description that only fits after collapsing whitespace', () => {
      const root = setUp(FILLED, true);
      const emitted: UpdateProfileDetailsRequest[] = [];
      fixture.componentInstance.saved.subscribe(body => emitted.push(body));
      const form = (fixture.componentInstance as unknown as { form: FormShape }).form;

      form.controls.description.setValue(`${'a'.repeat(240)}${' '.repeat(40)}b`);
      fixture.detectChanges();
      root.querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(emitted.length).toBe(1);
    });

    it('does not cut the description at 250 raw characters (the limit counts normalized text)', () => {
      const root = setUp(FILLED, true);

      typeInto(root, 'generic-textarea textarea', `${'a'.repeat(240)}${' '.repeat(40)}b`);

      const textarea = root.querySelector('generic-textarea textarea');
      expect(textarea?.hasAttribute('maxlength')).toBe(false);
      expect((textarea as HTMLTextAreaElement).value.length).toBe(281);
      expect(root.textContent).not.toContain('Máximo 250 caracteres.');
    });

    it('counts the description after normalizing whitespace', () => {
      const root = setUp(FILLED, true);

      typeInto(root, 'generic-textarea textarea', `  ${'a'.repeat(240)}${' '.repeat(40)}b  `);

      expect(root.querySelector('.counter')?.textContent?.trim()).toBe('242/250');
    });

    it('locks the selects while the save is in flight', () => {
      TestBed.configureTestingModule({ imports: [ProfileDetailsCardComponent] });
      fixture = TestBed.createComponent(ProfileDetailsCardComponent);
      fixture.componentRef.setInput('details', FILLED);
      fixture.componentRef.setInput('editing', true);
      fixture.componentRef.setInput('saving', true);
      fixture.detectChanges();

      const selects = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-select'),
      );
      expect(selects.length).toBe(2);
      for (const select of selects) {
        expect(select.querySelector('select, button')?.hasAttribute('disabled')).toBe(true);
      }
    });

    it('shows the error the page gives it', () => {
      TestBed.configureTestingModule({ imports: [ProfileDetailsCardComponent] });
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
    description: { value: string; setValue(value: string): void };
    emailVisibleToCourse: { value: boolean; setValue(value: boolean): void };
  };
}
