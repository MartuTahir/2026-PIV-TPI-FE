import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GenericInput } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizPointsRow, QuizPointsStepComponent } from './quiz-points-step.component';

const rows: QuizPointsRow[] = [
  {
    key: 'bank-10',
    position: 1,
    statement: '¿Cuál es la complejidad de la búsqueda binaria?',
    typeLabel: 'Opción múltiple',
    points: '60',
    error: '',
  },
  {
    key: 'draft-1',
    position: 2,
    statement: 'TCP es orientado a conexión.',
    typeLabel: 'Verdadero o falso',
    points: '',
    error: 'Ingresá un puntaje.',
  },
];

describe('QuizPointsStepComponent', () => {
  let fixture: ComponentFixture<QuizPointsStepComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizPointsStepComponent);
    fixture.componentRef.setInput('rows', rows);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('lists every question in order with its points field', () => {
    const items = Array.from(host.querySelectorAll('.points-row'));

    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('1');
    expect(items[0].textContent).toContain('¿Cuál es la complejidad de la búsqueda binaria?');
    expect(items[1].textContent).toContain('Verdadero o falso');
    expect(host.querySelectorAll('generic-input').length).toBe(2);
  });

  it('shows the problem of a points field next to it', () => {
    const inputs = fixture.debugElement.queryAll(By.directive(GenericInput));

    expect((inputs[1].componentInstance as GenericInput).error()).toBe('Ingresá un puntaje.');
  });

  it('emits the position and the value of the points typed', () => {
    const changes: { index: number; value: string }[] = [];
    fixture.componentInstance.pointsChange.subscribe(change => changes.push(change));
    const inputs = fixture.debugElement.queryAll(By.directive(GenericInput));

    (inputs[1].componentInstance as GenericInput).value.set('40');

    expect(changes).toEqual([{ index: 1, value: '40' }]);
  });
});
