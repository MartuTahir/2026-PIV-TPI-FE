import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { ChallengePublishMessageComponent } from '../../ui/challenge-publish-message/challenge-publish-message.component';
import { ChallengePublishPreviewPageComponent } from './challenge-publish-preview-page.component';

describe('ChallengePublishPreviewPageComponent', () => {
  let fixture: ComponentFixture<ChallengePublishPreviewPageComponent>;
  let component: ChallengePublishPreviewPageComponent;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const scenarioButtons = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll('.scenario-selector generic-button button'));

  const activeField = (): ChallengePublishMessageComponent =>
    fixture.debugElement.query(By.directive(ChallengePublishMessageComponent))
      .componentInstance as ChallengePublishMessageComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengePublishPreviewPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengePublishPreviewPageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('rendersThreeScenarioButtons_startsOnNormalScenario', () => {
    expect(scenarioButtons().length).toBe(3);
    expect(component.activeScenarioId()).toBe('normal');
  });

  it('selectingBlankScenario_switchesTitleAndDueDate_andRendersAFreshField', () => {
    expect(activeField().title()).toBe(component.scenarios[0].title);

    component.selectScenario('blank');
    fixture.detectChanges();

    const blankField = activeField();
    expect(blankField.title()).toBe(component.scenarios[1].title);
    expect(blankField.dueDate()).toBe(component.scenarios[1].dueDate);
    // Fresh instance: seeded with its own scenario's default, not leftover
    // text from the previously active scenario's field.
    expect(blankField.customText()).toBe(blankField.composedBody());
    expect(blankField.customText()).toContain(component.scenarios[1].title);
  });

  it('selectingHtmlScenario_rendersTheCopyPasteSample', () => {
    component.selectScenario('html');
    fixture.detectChanges();

    expect(host().querySelector('generic-code-block')).not.toBeNull();
    expect(host().textContent).toContain('script');
  });

  it('childConfirmedEvent_updatesLastConfirmed', () => {
    const field = activeField();

    field.confirmed.emit({
      title: 'x',
      dueDate: 'y',
      customText: 'z',
      sanitizedText: 'z',
      composedBody: 'z composed',
    });
    fixture.detectChanges();

    expect(component.lastConfirmed()?.composedBody).toBe('z composed');
    expect(host().textContent).toContain('z composed');
  });
});
