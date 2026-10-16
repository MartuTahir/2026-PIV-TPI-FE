import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';
import { HelpField } from '../../data-access/field-help.service';
import { FieldHelpComponent } from './field-help.component';

describe('FieldHelpComponent', () => {
  let fixture: ComponentFixture<FieldHelpComponent>;

  async function render(field: HelpField): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [FieldHelpComponent],
      providers: [provideSpanishI18n(), provideFakeAuthoringParameters()],
    }).compileComponents();
    fixture = TestBed.createComponent(FieldHelpComponent);
    fixture.componentRef.setInput('field', field);
    fixture.detectChanges();
  }

  function button(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!;
  }

  it('renders one real button that is not a submit, so it never sends a form', async () => {
    await render('coins');

    expect(button().type).toBe('button');
  });

  it('names the button after the field, not just "help"', async () => {
    await render('retries');

    expect(button().getAttribute('aria-label')).toBe('Ayuda sobre: Reintentos permitidos');
  });

  it('hides the decorative question mark from assistive technology', async () => {
    await render('coins');

    const glyph = (fixture.nativeElement as HTMLElement).querySelector('.field-help-glyph');
    expect(glyph?.getAttribute('aria-hidden')).toBe('true');
    expect(glyph?.textContent?.trim()).toBe('?');
  });

  it('is reachable by keyboard like any button', async () => {
    await render('coins');

    expect(button().tabIndex).toBeGreaterThanOrEqual(0);
    button().focus();
    expect(document.activeElement).toBe(button());
  });

  it('explains the field through the tooltip, with the live Backoffice figure', async () => {
    await render('retries');
    button().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Qué hace:');
    expect(text).toContain('máximo 4 reintentos');
  });
});
