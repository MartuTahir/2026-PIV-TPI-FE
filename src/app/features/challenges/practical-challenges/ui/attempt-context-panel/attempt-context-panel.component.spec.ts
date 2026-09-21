import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChallengeType, ProgrammingLanguage } from '../../data-access/practical-challenges.models';
import { AttemptContextPanelComponent } from './attempt-context-panel.component';

describe('AttemptContextPanelComponent', () => {
  let fixture: ComponentFixture<AttemptContextPanelComponent>;

  const createPanel = (): void => {
    fixture.componentRef.setInput('statement', 'Implementá la función');
    fixture.componentRef.setInput('modality', ChallengeType.AlgorithmsWithAutomaticTests);
    fixture.componentRef.setInput('language', ProgrammingLanguage.Java);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AttemptContextPanelComponent] });
    fixture = TestBed.createComponent(AttemptContextPanelComponent);
  });

  it('renders the statement, modality and language', () => {
    createPanel();

    const content = fixture.nativeElement.textContent;
    expect(content).toContain('Implementá la función');
    expect(content).toContain('Algoritmo con pruebas automáticas');
    expect(content).toContain('Java');
  });

  it('omits optional fields that are not provided', () => {
    createPanel();

    expect(fixture.nativeElement.textContent).not.toContain('Dificultad');
  });

  it('indicates when there are no enabled resources', () => {
    createPanel();

    expect(fixture.nativeElement.textContent).toContain('No hay recursos adicionales');
  });

  it('renders the enabled resources when provided', () => {
    createPanel();
    fixture.componentRef.setInput('challengeRepositoryUrl', 'https://github.com/org/base');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('https://github.com/org/base');
  });
});
