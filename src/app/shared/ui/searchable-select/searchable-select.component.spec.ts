import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';

import { SearchableSelectComponent } from './searchable-select.component';

describe('SearchableSelectComponent', () => {
  let fixture: ComponentFixture<SearchableSelectComponent>;
  let picked: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchableSelectComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(SearchableSelectComponent);
    fixture.componentRef.setInput('label', 'Curso');
    fixture.componentRef.setInput('options', [
      { value: 'c1', label: 'Programación II', searchTerms: ['2026-COURSE-01'] },
      { value: 'c2', label: 'Bases de Datos' },
      { value: 'c3', label: 'Programación III' },
    ]);
    picked = [];
    fixture.componentInstance.valueChange.subscribe(value => picked.push(value));
    fixture.detectChanges();
  });

  function input(): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector('input')!;
  }

  function options(): string[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[role="option"]'),
    ).map(option => option.textContent?.trim() ?? '');
  }

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function press(key: string): void {
    input().dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  it('layout_usesTheKitFieldAndControlClasses', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.field')?.classList.contains('tpi-field')).toBe(true);
    expect(element.querySelector('.control')?.classList.contains('tpi-control')).toBe(true);
  });

  it('escape_whileOpen_closesTheListWithoutReachingTheRestOfThePage', () => {
    const reachedThePage = vi.fn();
    document.addEventListener('keydown', reachedThePage);
    try {
      input().click();
      fixture.detectChanges();

      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(options()).toEqual([]);
      // A drawer around the picker listens to Escape on the document: it must stay open.
      expect(reachedThePage).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', reachedThePage);
    }
  });

  it('escape_whileClosed_isLeftToTheRestOfThePage', () => {
    const reachedThePage = vi.fn();
    document.addEventListener('keydown', reachedThePage);
    try {
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(reachedThePage).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', reachedThePage);
    }
  });

  it('click_opensTheWholeList', () => {
    input().click();
    fixture.detectChanges();

    expect(options()).toEqual(['Programación II', 'Bases de Datos', 'Programación III']);
  });

  function chevron(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button.chevron-btn',
    )!;
  }

  it('chevronButton_togglesTheListAndAnnouncesItsStateUnderAFixedName', () => {
    // GIVEN
    const toggle = chevron();
    expect(toggle.type).toBe('button');
    expect(toggle.getAttribute('aria-haspopup')).toBe('listbox');
    expect(toggle.getAttribute('aria-label')).toBe('Desplegar opciones');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    // WHEN
    toggle.click();
    fixture.detectChanges();

    // THEN
    expect(options()).toEqual(['Programación II', 'Bases de Datos', 'Programación III']);
    expect(toggle.getAttribute('aria-label')).toBe('Desplegar opciones');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    // WHEN
    toggle.click();
    fixture.detectChanges();

    // THEN
    expect(options()).toEqual([]);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('chevronButton_focusesTheInputOnlyWhenItOpensTheList', () => {
    // GIVEN
    const toggle = chevron();

    // WHEN
    toggle.click();
    fixture.detectChanges();

    // THEN
    expect(document.activeElement).toBe(input());

    // WHEN: closing, the input shows the picked option again, so typing must not land there
    toggle.focus();
    toggle.click();
    fixture.detectChanges();

    // THEN
    expect(document.activeElement).toBe(toggle);
  });

  it('chevronButton_disabled_doesNotOpenTheList', () => {
    // GIVEN
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    // WHEN
    chevron().click();
    fixture.detectChanges();

    // THEN
    expect(chevron().disabled).toBe(true);
    expect(options()).toEqual([]);
  });

  it('typing_filtersIgnoringCaseAndAccents', () => {
    type('PROGRAMACION');

    expect(options()).toEqual(['Programación II', 'Programación III']);
  });

  it('typing_matchesSearchTermsWithoutShowingThemAsOptionText', () => {
    type('2026-course');

    expect(options()).toEqual(['Programación II']);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('2026-COURSE-01');
  });

  it('typing_noMatch_saysSo', () => {
    type('zzz');

    expect(options()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin coincidencias');
  });

  it('arrowsAndEnter_pickTheActiveOption', () => {
    type('prog');
    press('ArrowDown');
    press('Enter');

    expect(picked).toEqual(['c3']);
    expect(options()).toEqual([]);
  });

  it('escape_closesWithoutPicking', () => {
    type('bases');
    press('Escape');

    expect(picked).toEqual([]);
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });

  it('closed_showsThePickedOptionLabel', () => {
    fixture.componentRef.setInput('value', 'c2');
    fixture.detectChanges();

    expect(fixture.componentInstance.text()).toBe('Bases de Datos');
  });

  describe('hint, error and required', () => {
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    it('noHintNoError_leavesTheInputWithoutValidationAttributes', () => {
      expect(input().getAttribute('aria-invalid')).toBeNull();
      expect(input().getAttribute('aria-describedby')).toBeNull();
      expect(input().getAttribute('aria-required')).toBeNull();
      expect(host().querySelector('.field-hint, .field-error')).toBeNull();
    });

    it('hint_isShownAndDescribesTheInput', () => {
      fixture.componentRef.setInput('hint', 'Dejalo vacío para ver todos.');
      fixture.detectChanges();

      const hint = host().querySelector('.field-hint');
      expect(hint?.textContent?.trim()).toBe('Dejalo vacío para ver todos.');
      expect(input().getAttribute('aria-describedby')).toBe(hint?.id ?? null);
      expect(input().getAttribute('aria-invalid')).toBeNull();
    });

    it('error_marksTheInputInvalidAndIsAnnouncedAsAnAlert', () => {
      fixture.componentRef.setInput('error', 'El curso es obligatorio.');
      fixture.detectChanges();

      const error = host().querySelector('.field-error');
      expect(error?.textContent?.trim()).toBe('El curso es obligatorio.');
      expect(error?.getAttribute('role')).toBe('alert');
      expect(input().getAttribute('aria-invalid')).toBe('true');
      expect(input().getAttribute('aria-describedby')).toBe(error?.id ?? null);
    });

    it('error_replacesTheHintInsteadOfStackingBoth', () => {
      fixture.componentRef.setInput('hint', 'Una ayuda.');
      fixture.componentRef.setInput('error', 'Un error.');
      fixture.detectChanges();

      expect(host().querySelector('.field-hint')).toBeNull();
      expect(host().querySelectorAll('.field-error').length).toBe(1);
    });

    it('required_isSaidInTextAndToAssistiveTechnology', () => {
      fixture.componentRef.setInput('required', true);
      fixture.detectChanges();

      expect(input().getAttribute('aria-required')).toBe('true');
      expect(host().querySelector('label')?.textContent).toContain('obligatorio');
    });

    it('requiredLabel_canBeTranslated', () => {
      fixture.componentRef.setInput('required', true);
      fixture.componentRef.setInput('requiredLabel', 'required');
      fixture.detectChanges();

      expect(host().querySelector('label')?.textContent).toContain('required');
    });
  });
});
