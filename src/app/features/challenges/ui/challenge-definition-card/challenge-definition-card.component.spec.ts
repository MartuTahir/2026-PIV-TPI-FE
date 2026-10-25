import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeDefinitionCardComponent } from './challenge-definition-card.component';

const elementOf = (fixture: ComponentFixture<ChallengeDefinitionCardComponent>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

describe('ChallengeDefinitionCardComponent', () => {
  let fixture: ComponentFixture<ChallengeDefinitionCardComponent>;
  let component: ChallengeDefinitionCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeDefinitionCardComponent],
      providers: [provideSpanishI18n()],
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

  it('hides practical fields for theoretical challenges', () => {
    component.type.set('THEORETICAL');
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('.practical-only')).toBeNull();
  });

  it('disables both type options when the type is locked', () => {
    fixture.componentRef.setInput('isTypeLocked', true);
    fixture.detectChanges();

    expect(component.typeOptions().every(option => option.disabled)).toBe(true);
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
