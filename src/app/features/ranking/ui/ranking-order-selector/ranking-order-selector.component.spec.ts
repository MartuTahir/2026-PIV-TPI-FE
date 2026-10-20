import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericButton, GenericSelect } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RankingOrderSelectorComponent } from './ranking-order-selector.component';

describe('RankingOrderSelectorComponent', () => {
  let fixture: ComponentFixture<RankingOrderSelectorComponent>;
  let component: RankingOrderSelectorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RankingOrderSelectorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(RankingOrderSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('currentOrder', 'XP');
    fixture.detectChanges();
  });

  function selectOption(value: string): void {
    const select = fixture.debugElement.query(By.directive(GenericSelect));
    select.triggerEventHandler('valueChange', value);
    fixture.detectChanges();
  }

  function rootEl(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function actionButton(index = 0): HTMLElement {
    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    const host = buttons[index].nativeElement as HTMLElement;
    return host.querySelector('button') ?? host;
  }

  it('renders with initial order XP', () => {
    expect(rootEl().querySelector('generic-select')).toBeTruthy();
    expect(rootEl().querySelector('.error-wrap')).toBeNull();
  });

  it('emits orderSelected when a different order is selected', () => {
    const emitted: string[] = [];
    component.orderSelected.subscribe(val => emitted.push(val));

    selectOption('SCORE');

    expect(emitted).toEqual(['SCORE']);
  });

  it('does not emit orderSelected if the same order is selected', () => {
    const emitted: string[] = [];
    component.orderSelected.subscribe(val => emitted.push(val));

    selectOption('XP');

    expect(emitted).toEqual([]);
  });

  it('disables control and shows indicator while saving', () => {
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();

    expect(rootEl().querySelector('.saving-indicator')).toBeTruthy();
    const select = fixture.debugElement.query(By.directive(GenericSelect))
      .componentInstance as GenericSelect;
    expect(select.disabled()).toBe(true);
  });

  it('shows error state when error input is true and emits retry or cancel', () => {
    fixture.componentRef.setInput('error', true);
    fixture.detectChanges();

    expect(rootEl().querySelector('.error-wrap')).toBeTruthy();

    let retried = false;
    let wasCancelled = false;
    component.retry.subscribe(() => {
      retried = true;
    });
    component.cancelled.subscribe(() => {
      wasCancelled = true;
    });

    actionButton(0).click();
    expect(retried).toBe(true);

    actionButton(1).click();
    expect(wasCancelled).toBe(true);
  });

  it('resets GenericSelect value back to currentOrder and emits cancelled on error cancel', () => {
    let wasCancelled = false;
    component.cancelled.subscribe(() => {
      wasCancelled = true;
    });

    selectOption('SCORE');
    fixture.componentRef.setInput('error', true);
    fixture.detectChanges();

    const select = fixture.debugElement.query(By.directive(GenericSelect))
      .componentInstance as GenericSelect;
    expect(select.value()).toBe('SCORE');

    actionButton(1).click();
    fixture.detectChanges();

    expect(select.value()).toBe('XP');
    expect(wasCancelled).toBe(true);
  });
});
