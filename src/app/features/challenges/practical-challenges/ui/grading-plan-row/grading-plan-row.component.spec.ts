import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingPlanRowComponent } from './grading-plan-row.component';

describe('GradingPlanRowComponent', () => {
  let fixture: ComponentFixture<GradingPlanRowComponent>;
  let changes: number[];
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const weightInput = (): HTMLInputElement => root().querySelector('.weight-input input')!;
  const key = (target: HTMLElement, value: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    changes = [];
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanRowComponent);
    fixture.componentRef.setInput('name', 'Corrección');
    fixture.componentRef.setInput('description', 'Pasa las pruebas.');
    fixture.componentRef.setInput('weight', 60);
    fixture.componentInstance.weightChange.subscribe(value => changes.push(value));
    fixture.detectChanges();
  });

  it('shows the exact weight before the bar, both named after the evaluation', () => {
    const weight = root().querySelector('.row-weight')!;
    expect(weight.children[0].tagName.toLowerCase()).toBe('generic-input');
    expect(weight.children[1].tagName.toLowerCase()).toBe('app-rubric-weight-slider');
    expect(weightInput().value).toBe('60');
    expect(root().textContent).toContain('Peso de Corrección');
    expect(root().querySelector('[role="slider"]')?.getAttribute('aria-valuenow')).toBe('60');
  });

  it('accepts only digits and one separator in the weight', () => {
    const input = weightInput();
    expect(key(input, 'a').defaultPrevented).toBe(true);
    expect(key(input, '-').defaultPrevented).toBe(true);
    expect(key(input, '5').defaultPrevented).toBe(false);
    expect(key(input, ',').defaultPrevented).toBe(false);
    input.value = '5,5';
    expect(key(input, '.').defaultPrevented).toBe(true);
    expect(key(input, 'Backspace').defaultPrevented).toBe(false);
  });

  it('reads the weight once the box is left: leading zeros gone, two decimals, within range', () => {
    const input = weightInput();
    input.value = '0033,456';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(changes).toEqual([33.46]);
    expect(input.value).toBe('33,46');

    input.value = '250';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(changes).toEqual([33.46, 100]);
  });

  it('puts the weight back when the box is left empty', () => {
    const input = weightInput();
    input.value = '';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(changes).toEqual([]);
    expect(input.value).toBe('60');
  });

  it('opens and closes its body from the chevron, with the state exposed', () => {
    const toggle = root().querySelector<HTMLButtonElement>('.row-more button')!;
    const body = root().querySelector<HTMLElement>('.row-body')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(body.id);
    expect(body.hidden).toBe(true);

    toggle.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.expanded()).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(body.hidden).toBe(false);
  });

  it('shows the stored weight again when the plan clamps or ignores the number typed', () => {
    // A lone item with auto-balance stays at 100: the parent keeps the weight as it was.
    fixture.componentRef.setInput('weight', 100);
    fixture.detectChanges();
    const input = weightInput();
    input.value = '50';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();

    expect(changes).toEqual([50]);
    expect(weightInput().value).toBe('100');
  });

  it('writes the weight with the decimal separator of the screen language', () => {
    fixture.componentRef.setInput('weight', 46.81);
    fixture.detectChanges();
    expect(weightInput().value).toBe('46,81');
  });
});
