import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { LanguageCatalogService } from '../../practical-challenges/data-access/language-catalog.service';
import { provideFakeLanguageCatalog } from '../../practical-challenges/data-access/language-catalog-testing';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';
import {
  JAVA_LANGUAGE,
  LanguageDescriptor,
} from '../../practical-challenges/data-access/language-registry';
import { ChallengeDefinitionCardComponent } from './challenge-definition-card.component';

const elementOf = (fixture: ComponentFixture<ChallengeDefinitionCardComponent>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

describe('ChallengeDefinitionCardComponent', () => {
  let fixture: ComponentFixture<ChallengeDefinitionCardComponent>;
  let component: ChallengeDefinitionCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeDefinitionCardComponent],
      providers: [
        provideSpanishI18n(),
        provideFakeLanguageCatalog(),
        provideFakeAuthoringParameters(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeDefinitionCardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('has no opening or deadline controls', () => {
    const root = elementOf(fixture);

    expect(root.querySelector('generic-date-field')).toBeNull();
    expect(root.querySelector('generic-time-field')).toBeNull();
    expect(root.querySelector('#opensMode')).toBeNull();
    expect(root.querySelector('#dueMode')).toBeNull();
  });

  it('keeps the full challenge title available when the heading is visually shortened', () => {
    component.title.set('A very long challenge title that does not fit in the card header');
    fixture.detectChanges();

    const heading = elementOf(fixture).querySelector<HTMLHeadingElement>('#hChallenge');
    expect(heading?.textContent?.trim()).toBe(component.title());
    expect(heading?.closest('generic-tooltip')).not.toBeNull();
    expect(heading?.hasAttribute('title')).toBe(false);
  });

  it('hides practical fields for theoretical challenges', () => {
    component.type.set('THEORETICAL');
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('.practical-only')).toBeNull();
  });

  it('keeps the SQL modality on screen, locked, with the single choice named', () => {
    component.programmingLanguage.set('JAVA');
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('#modality')).not.toBeNull();

    fixture.componentRef.setInput('practicalTypeOptions', [
      { value: 'SQL_QUERY', label: 'Consulta SQL' },
    ]);
    fixture.componentRef.setInput('languageOptions', [{ value: 'SQL', label: 'SQL' }]);
    component.programmingLanguage.set('SQL');
    fixture.detectChanges();

    const root = elementOf(fixture);
    expect(root.querySelector('#modality')).not.toBeNull();
    expect(component.modalityLocked()).toBe(true);
    expect(root.textContent).toContain('Con SQL sólo está disponible: Consulta SQL.');
    expect(root.querySelector('#language')).not.toBeNull();
  });

  it('locks a single-modality language with the pair named instead of forcing it silently', () => {
    fixture.componentRef.setInput('practicalTypeOptions', [
      { value: 'ALGORITHMS_WITH_TESTS', label: 'Algoritmos con tests automáticos' },
    ]);
    fixture.componentRef.setInput('languageOptions', [
      { value: 'JAVASCRIPT', label: 'JavaScript' },
    ]);
    component.programmingLanguage.set('JAVASCRIPT');
    fixture.detectChanges();

    const root = elementOf(fixture);
    expect(component.modalityLocked()).toBe(true);
    expect(root.querySelector('#modality')).not.toBeNull();
    expect(root.textContent).toContain(
      'Con JavaScript sólo está disponible: Algoritmos con tests automáticos.',
    );
    expect(root.querySelector('#frontendKind')).not.toBeNull();

    // A language with several modalities gets the field open and the reason gone.
    fixture.componentRef.setInput('practicalTypeOptions', [
      { value: 'ALGORITHMS_WITH_TESTS', label: 'Algoritmos con tests automáticos' },
      { value: 'REFACTORING', label: 'Refactorización' },
    ]);
    fixture.detectChanges();

    expect(component.modalityLocked()).toBe(false);
    expect(root.textContent).not.toContain('Con JavaScript sólo está disponible');
  });

  it('disables both type options when the type is locked', () => {
    fixture.componentRef.setInput('isTypeLocked', true);
    fixture.detectChanges();

    expect(component.typeOptions().every(option => option.disabled)).toBe(true);
  });

  it('shows backend-provided frontend choices for the selected language', () => {
    const catalog = TestBed.inject(LanguageCatalogService);
    (
      catalog.languages as import('@angular/core').WritableSignal<readonly LanguageDescriptor[]>
    ).set([{ ...JAVA_LANGUAGE, availableFrontendKinds: ['none', 'angular'] }]);
    component.programmingLanguage.set('JAVA');
    fixture.detectChanges();

    expect(component.frontendOptions().map(option => option.value)).toEqual(['none', 'angular']);
    expect(elementOf(fixture).querySelector('#frontendKind')).not.toBeNull();
  });

  it('forces the single-project frontend for refactoring', () => {
    const catalog = TestBed.inject(LanguageCatalogService);
    (
      catalog.languages as import('@angular/core').WritableSignal<readonly LanguageDescriptor[]>
    ).set([{ ...JAVA_LANGUAGE, availableFrontendKinds: ['none', 'angular'] }]);
    component.programmingLanguage.set('JAVA');
    component.frontendKind.set('angular');
    fixture.detectChanges();

    component.onPracticalTypeChange('REFACTORING');
    fixture.detectChanges();

    expect(component.frontendKinds()).toEqual(['none']);
    expect(component.offersFrontendChoices()).toBe(false);
    expect(component.frontendKind()).toBe('none');
  });

  it('clears an unavailable frontend when the language changes', () => {
    const catalog = TestBed.inject(LanguageCatalogService);
    (
      catalog.languages as import('@angular/core').WritableSignal<readonly LanguageDescriptor[]>
    ).set([
      { ...JAVA_LANGUAGE, availableFrontendKinds: ['none', 'angular'] },
      {
        ...JAVA_LANGUAGE,
        code: 'PYTHON',
        name: 'Python',
        availableFrontendKinds: ['none'],
      },
    ]);
    component.programmingLanguage.set('JAVA');
    component.frontendKind.set('angular');

    component.onLanguageChange('PYTHON');
    fixture.detectChanges();

    expect(component.frontendKind()).toBe('none');
    const root = elementOf(fixture);
    // The field stays on screen, locked, and says why instead of disappearing (error sheet row).
    expect(root.querySelector('#frontendKind')).not.toBeNull();
    expect(root.textContent).toContain('Frontend sólo está disponible con Java.');
  });

  it('renders title and description errors with invalid field feedback', () => {
    fixture.componentRef.setInput('titleError', 'Completá el título.');
    fixture.componentRef.setInput('descriptionError', 'La descripción es demasiado larga.');
    fixture.detectChanges();

    const root = elementOf(fixture);
    expect(root.querySelector('#challenge-editor-errors')?.getAttribute('role')).toBe('alert');
    expect(root.textContent).toContain('Completá el título.');
    expect(root.textContent).toContain('La descripción es demasiado larga.');
  });

  it('picks the difficulty with the carousel, from its arrows and from the keyboard', () => {
    const root = elementOf(fixture);
    const carousel = root.querySelector<HTMLElement>('generic-carousel [role="listbox"]')!;
    const selected = (): string | undefined =>
      carousel.querySelector('[aria-selected="true"]')?.textContent?.trim();
    expect(carousel.getAttribute('aria-label')).toBe('Dificultad');
    expect(selected()).toBe('Medio');

    root.querySelector<HTMLButtonElement>('generic-carousel .arrow.next')!.click();
    fixture.detectChanges();
    expect(component.difficulty()).toBe('ADVANCED');
    expect(selected()).toBe('Difícil');

    carousel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(component.difficulty()).toBe('BASIC');
  });

  it('keeps the difficulty carousel out of reach while the card is read only', () => {
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const next = elementOf(fixture).querySelector<HTMLButtonElement>(
      'generic-carousel .arrow.next',
    )!;
    expect(next.disabled).toBe(true);
    expect(component.difficulty()).toBe('MEDIUM');
  });

  it('renders type and difficulty errors in accessible danger callouts', () => {
    fixture.componentRef.setInput('typeError', 'Elegí un tipo válido.');
    fixture.componentRef.setInput('difficultyError', 'Elegí una dificultad válida.');
    fixture.detectChanges();

    const alerts = elementOf(fixture).querySelectorAll('.err[role="alert"]');
    expect(alerts.length).toBe(2);
    expect(alerts[0].textContent).toContain('Elegí un tipo válido.');
    expect(alerts[1].textContent).toContain('Elegí una dificultad válida.');
  });
});
