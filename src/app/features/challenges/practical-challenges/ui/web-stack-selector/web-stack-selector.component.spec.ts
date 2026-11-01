import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericOptionCards } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { WebStackOption } from '../../data-access/technology-selection.models';
import { NO_STACK_VALUE, WebStackSelectorComponent } from './web-stack-selector.component';

const SPRING: WebStackOption = {
  id: 'java-spring-boot-h2',
  technologyId: 'java',
  technology: 'Java',
  framework: 'spring-boot',
  persistence: 'h2',
  available: true,
  reasonCode: null,
};

const JAVALIN: WebStackOption = {
  id: 'java-javalin-h2',
  technologyId: 'java',
  technology: 'Java',
  framework: 'javalin',
  persistence: 'h2',
  available: false,
  reasonCode: 'TEMPLATE_PIN_MISSING',
};

describe('WebStackSelectorComponent', () => {
  let fixture: ComponentFixture<WebStackSelectorComponent>;
  let component: WebStackSelectorComponent;

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function cardsOf(
    target: ComponentFixture<WebStackSelectorComponent> = fixture,
  ): GenericOptionCards {
    return target.debugElement.query(By.directive(GenericOptionCards))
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

  it('offers the stacks with their technology, framework and persistence', () => {
    const options = cardsOf().options();

    expect(options.map(option => option.value)).toEqual([
      NO_STACK_VALUE,
      'java-spring-boot-h2',
      'java-javalin-h2',
    ]);
    expect(options[1]?.title).toBe('Java');
    expect(options[1]?.description).toBe('Framework: spring-boot · Persistencia: h2');
  });

  it('offers a card that clears the choice and selects it while no stack is chosen', () => {
    const options = cardsOf().options();

    expect(options[0]?.title).toBe('Sin stack específico');
    expect(cardsOf().value()).toBe(NO_STACK_VALUE);

    fixture.componentRef.setInput('value', 'java-spring-boot-h2');
    fixture.detectChanges();

    expect(cardsOf().value()).toBe('java-spring-boot-h2');
  });

  it('reports no stack when the author picks the card that clears the choice', () => {
    const chosen: (string | null)[] = [];
    component.chosen.subscribe(id => chosen.push(id));
    fixture.componentRef.setInput('value', 'java-spring-boot-h2');
    fixture.detectChanges();

    const radios = Array.from(root().querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    radios[0]?.click();
    fixture.detectChanges();

    expect(chosen).toEqual([null]);
  });

  it('says a stack has no persistence instead of leaving the field out', () => {
    fixture.componentRef.setInput('stacks', [{ ...SPRING, persistence: null }]);
    fixture.detectChanges();

    expect(cardsOf().options()[1]?.description).toContain('Sin persistencia');
  });

  it('disables the stacks the backend marks unavailable and translates the code it gave', () => {
    const options = cardsOf().options();

    expect(options[0]?.disabled).toBe(false);
    expect(options[1]?.disabled).toBe(false);
    expect(options[2]?.disabled).toBe(true);
    expect(options[2]?.disabledReason).toBe('Al stack le falta la plantilla verificada.');
    expect(root().textContent).toContain('Al stack le falta la plantilla verificada.');
  });

  it('explains an unavailable code the screen does not know with a generic reason', () => {
    fixture.componentRef.setInput('stacks', [{ ...JAVALIN, reasonCode: 'SOMETHING_NEW' }]);
    fixture.detectChanges();

    expect(cardsOf().options()[1]?.disabledReason).toBe('No disponible ahora');
  });

  it('explains an unavailable stack the backend gave no reason for', () => {
    fixture.componentRef.setInput('stacks', [{ ...JAVALIN, reasonCode: null }]);
    fixture.detectChanges();

    expect(cardsOf().options()[1]?.disabledReason).toBe('No se ofrece para este tipo de desafío');
  });

  it('locks every stack while the form cannot be edited, keeping the reason of the unavailable ones', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const options = cardsOf().options();
    expect(options.every(option => option.disabled)).toBe(true);
    expect(options[1]?.disabledReason).toBeUndefined();
    expect(options[2]?.disabledReason).toBe('Al stack le falta la plantilla verificada.');
  });

  it('reports the chosen stack and keeps the one it was given selected', () => {
    const chosen: (string | null)[] = [];
    component.chosen.subscribe(id => chosen.push(id));

    cardsOf().value.set('java-spring-boot-h2');
    fixture.componentRef.setInput('value', 'java-spring-boot-h2');
    fixture.detectChanges();

    expect(chosen).toEqual(['java-spring-boot-h2']);
    expect(cardsOf().value()).toBe('java-spring-boot-h2');
  });

  it('names the group for assistive technology', () => {
    expect(cardsOf().label()).toBe('Stack del backend');
    expect(root().querySelector('h3')?.textContent?.trim()).toBe('Stack del backend');
  });

  it('gives each instance its own heading id and radio group, so two of them do not collide', () => {
    const second = TestBed.createComponent(WebStackSelectorComponent);
    second.componentRef.setInput('stacks', [SPRING]);
    second.detectChanges();

    const heading = (target: ComponentFixture<WebStackSelectorComponent>): string | null =>
      (target.nativeElement as HTMLElement).querySelector('h3')?.getAttribute('id') ?? null;

    expect(heading(fixture)).not.toBeNull();
    expect(heading(fixture)).not.toBe(heading(second));
    expect(cardsOf().name()).not.toBe(cardsOf(second).name());
  });
});
