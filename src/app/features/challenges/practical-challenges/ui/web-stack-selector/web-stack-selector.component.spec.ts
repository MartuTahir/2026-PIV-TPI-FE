import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericOptionCards } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { WebStackOption } from '../../data-access/technology-selection.models';
import { WebStackSelectorComponent } from './web-stack-selector.component';

const SPRING: WebStackOption = {
  id: 'java-spring-boot-h2',
  technology: 'Java',
  framework: 'spring-boot',
  persistence: 'h2',
  available: true,
  reason: null,
};

const JAVALIN: WebStackOption = {
  id: 'java-javalin-h2',
  technology: 'Java',
  framework: 'javalin',
  persistence: 'h2',
  available: false,
  reason: 'The base image is not published',
};

describe('WebStackSelectorComponent', () => {
  let fixture: ComponentFixture<WebStackSelectorComponent>;
  let component: WebStackSelectorComponent;

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function cards(): GenericOptionCards {
    return fixture.debugElement.query(By.directive(GenericOptionCards))
      .componentInstance as GenericOptionCards;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WebStackSelectorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(WebStackSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('stacks', [SPRING, JAVALIN]);
    fixture.detectChanges();
  });

  it('shows the technology, framework and persistence of every stack the platform offers', () => {
    const options = cards().options();

    expect(options.map(option => option.value)).toEqual(['java-spring-boot-h2', 'java-javalin-h2']);
    expect(options[0]?.title).toBe('Java');
    expect(options[0]?.description).toBe('Framework: spring-boot · Persistencia: h2');
  });

  it('says a stack has no persistence instead of leaving the field out', () => {
    fixture.componentRef.setInput('stacks', [{ ...SPRING, persistence: null }]);
    fixture.detectChanges();

    expect(cards().options()[0]?.description).toContain('Sin persistencia');
  });

  it('disables the stacks the backend marks unavailable and shows the reason it gave', () => {
    const options = cards().options();

    expect(options[0]?.disabled).toBe(false);
    expect(options[1]?.disabled).toBe(true);
    expect(options[1]?.disabledReason).toBe('The base image is not published');
    expect(root().textContent).toContain('The base image is not published');
  });

  it('explains an unavailable stack the backend gave no reason for', () => {
    fixture.componentRef.setInput('stacks', [{ ...JAVALIN, reason: null }]);
    fixture.detectChanges();

    expect(cards().options()[0]?.disabledReason).toBe('No se ofrece para este tipo de desafío');
  });

  it('locks every stack while the form cannot be edited, keeping the backend reason of the unavailable ones', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const options = cards().options();
    expect(options.every(option => option.disabled)).toBe(true);
    expect(options[0]?.disabledReason).toBeUndefined();
    expect(options[1]?.disabledReason).toBe('The base image is not published');
  });

  it('reports the chosen stack and keeps the one it was given selected', () => {
    const chosen: string[] = [];
    component.chosen.subscribe(id => chosen.push(id));

    cards().value.set('java-spring-boot-h2');
    fixture.componentRef.setInput('value', 'java-spring-boot-h2');
    fixture.detectChanges();

    expect(chosen).toEqual(['java-spring-boot-h2']);
    expect(cards().value()).toBe('java-spring-boot-h2');
  });

  it('names the group for assistive technology', () => {
    expect(cards().label()).toBe('Stack del backend');
    expect(root().querySelector('h3')?.textContent?.trim()).toBe('Stack del backend');
  });
});
