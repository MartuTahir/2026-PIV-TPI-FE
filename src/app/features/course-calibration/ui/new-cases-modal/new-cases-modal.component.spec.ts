import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericRadioGroup, GenericSegmented } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NewCasesModalComponent } from './new-cases-modal.component';

describe('NewCasesModalComponent', () => {
  let fixture: ComponentFixture<NewCasesModalComponent>;
  /** The dialog's own choices are protected: the test drives them as the template does. */
  const choice = (): { who: WritableSignal<string>; count: WritableSignal<string> } =>
    fixture.componentInstance as unknown as {
      who: WritableSignal<string>;
      count: WritableSignal<string>;
    };
  const text = (): string => document.body.textContent ?? '';
  const button = (label: string): GenericButton =>
    fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(item => (item.nativeElement as HTMLElement).textContent?.trim() === label)!
      .componentInstance as GenericButton;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NewCasesModalComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(NewCasesModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('rubricName', 'Entrega TP1 · v2');
    fixture.detectChanges();
  });

  it('asks how many cases and who writes them, for the rubric as published', () => {
    expect(text()).toContain('Casos nuevos para «Entrega TP1 · v2». La rúbrica no cambia.');
    const count = fixture.debugElement.query(By.directive(GenericSegmented))
      .componentInstance as GenericSegmented;
    expect(count.options().map(option => option.label)).toEqual(['3', '4', '5']);
    expect(count.value()).toBe('3');
    const who = fixture.debugElement.query(By.directive(GenericRadioGroup))
      .componentInstance as GenericRadioGroup;
    expect(who.options().map(option => option.label)).toEqual(['Yo, a mano']);
  });

  it('offers the platform AI and another AI for a course rubric only', () => {
    fixture.componentRef.setInput('withAi', true);
    fixture.detectChanges();
    const who = fixture.debugElement.query(By.directive(GenericRadioGroup))
      .componentInstance as GenericRadioGroup;
    expect(who.options().map(option => option.label)).toEqual([
      'Yo, a mano',
      'IA de la organización',
      'Con IA externa',
    ]);
  });

  it('cannot start while the server cannot save new cases, and says so', () => {
    expect(text()).toContain('Todavía no disponible');
    expect(button('Empezar').disabled()).toBe(true);
    fixture.componentRef.setInput('available', true);
    fixture.detectChanges();
    expect(button('Empezar').disabled()).toBe(false);
  });

  it('starts with who writes the cases and how many', () => {
    const begin = vi.fn();
    fixture.componentInstance.begin.subscribe(begin);
    fixture.componentRef.setInput('available', true);
    fixture.componentRef.setInput('withAi', true);
    fixture.detectChanges();
    choice().who.set('external');
    choice().count.set('4');
    fixture.detectChanges();
    (
      fixture.debugElement
        .queryAll(By.directive(GenericButton))
        .find(item => (item.nativeElement as HTMLElement).textContent?.trim() === 'Empezar')!
        .nativeElement as HTMLElement
    )
      .querySelector('button')!
      .click();
    expect(begin).toHaveBeenCalledWith({ count: 4, who: 'external' });
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('closes with Cancel', () => {
    (
      fixture.debugElement
        .queryAll(By.directive(GenericButton))
        .find(item => (item.nativeElement as HTMLElement).textContent?.trim() === 'Cancelar')!
        .nativeElement as HTMLElement
    )
      .querySelector('button')!
      .click();
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
