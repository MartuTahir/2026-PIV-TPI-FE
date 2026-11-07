import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericDataList, GenericDrawer } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RunAttempt, RunDetail, RunDetailDrawerComponent } from './run-detail-drawer.component';

const attempt = (id: string, overrides: Partial<RunAttempt> = {}): RunAttempt => ({
  id,
  status: 'notPassed',
  difference: 7.4,
  maxError: 15,
  byCriterion: [],
  rows: [],
  ...overrides,
});

const detail = (overrides: Partial<RunDetail> = {}): RunDetail => ({
  id: 'r1',
  status: 'notPassed',
  rubric: 'Entrega TP1 · v2',
  date: '31/10 12:00',
  difference: 7.4,
  progress: 100,
  caseCount: 3,
  criteria: ['Claridad', 'Corrección'],
  runs: [attempt('r1')],
  ...overrides,
});

describe('RunDetailDrawerComponent', () => {
  let fixture: ComponentFixture<RunDetailDrawerComponent>;
  const text = (): string => document.body.textContent ?? '';
  const buttons = (): GenericButton[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .map(item => item.componentInstance as GenericButton);
  const label = (button: GenericButton): string =>
    (
      fixture.debugElement
        .queryAll(By.directive(GenericButton))
        .find(item => item.componentInstance === button)?.nativeElement as HTMLElement
    ).textContent?.trim() ?? '';

  const show = (value: RunDetail, inputs: Record<string, unknown> = {}): void => {
    fixture.componentRef.setInput('detail', value);
    for (const [key, input] of Object.entries(inputs)) fixture.componentRef.setInput(key, input);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RunDetailDrawerComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    });
    fixture = TestBed.createComponent(RunDetailDrawerComponent);
    fixture.componentRef.setInput('open', true);
    show(detail());
  });

  it('opens on the right with the rubric and the state in plain words', () => {
    const drawer = fixture.debugElement.query(By.directive(GenericDrawer))
      .componentInstance as GenericDrawer;
    expect(drawer.side()).toBe('right');
    expect(drawer.title()).toBe('Entrega TP1 · v2');
    expect(text()).toContain('No aprobó');
    expect(text()).toContain('más de 5 puntos en promedio');
  });

  it('lists the facts, with the two limits and the criteria by name', () => {
    const facts = fixture.debugElement.query(By.directive(GenericDataList))
      .componentInstance as GenericDataList;
    expect(facts.items().map(item => [item.label, item.value])).toEqual([
      ['Diferencia con tus notas', '7,4 puntos'],
      ['Máximo para aprobar', '5 puntos'],
      ['Error individual máximo permitido', '10 puntos'],
      ['Casos de prueba', 3],
      ['Criterios', 'Claridad, Corrección'],
    ]);
  });

  it('uses the singular only for exactly one point', () => {
    show(detail({ difference: 1 }));
    expect(text()).toContain('1 punto');
    expect(text()).not.toContain('1 puntos');
    show(detail({ difference: 1.5 }));
    expect(text()).toContain('1,5 puntos');
  });

  it('shows every run supplied by the stability group with its own difference', () => {
    show(
      detail({
        runs: [
          attempt('a', { status: 'passed', difference: 2 }),
          attempt('b', { status: 'running', difference: null }),
          attempt('c', { difference: 7.4 }),
        ],
      }),
    );
    expect(text()).toContain('Las 3 corridas');
    expect(text()).toContain('Corrida 1 de 3');
    expect(text()).toContain('Corrida 2 de 3');
    expect(text()).toContain('Corrida 3 de 3');
    expect(text()).toContain('2 puntos');
    expect(text()).toContain('Diferencia promedio de las corridas');
  });

  it('names a single run as such', () => {
    expect(text()).toContain('La corrida');
    expect(text()).toContain('Corrida única');
  });

  it('offers to activate a passed calibration only when it can be activated', () => {
    const activate = vi.fn();
    fixture.componentInstance.activate.subscribe(activate);
    show(detail({ status: 'passed' }));
    expect(buttons().some(button => label(button) === 'Activar en el curso')).toBe(false);
    show(detail({ status: 'passed' }), { canActivate: true });
    const button = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(
        item => (item.nativeElement as HTMLElement).textContent?.trim() === 'Activar en el curso',
      );
    (button!.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('says the case by case numbers are missing and asks again on retry', () => {
    const retry = vi.fn();
    fixture.componentInstance.retryMetrics.subscribe(retry);
    expect(text()).not.toContain('No pudimos cargar las notas caso por caso');
    show(detail(), { metricsError: true });
    expect(text()).toContain('No pudimos cargar las notas caso por caso de esta calibración.');
    const button = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(item => (item.nativeElement as HTMLElement).textContent?.trim() === 'Reintentar');
    (button!.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('never reads a server failure as the rubric failing, and offers to launch it again', () => {
    const relaunch = vi.fn();
    fixture.componentInstance.relaunch.subscribe(relaunch);
    show(detail({ status: 'serverFailed', difference: null }), { canRelaunch: true });
    expect(text()).toContain('No fue por tu rúbrica');
    expect(text()).toContain('Sin resultado');
    const again = buttons().find(button => label(button) === 'Volver a lanzar');
    expect(again).toBeDefined();
    (
      fixture.debugElement
        .queryAll(By.directive(GenericButton))
        .find(item => item.componentInstance === again)!.nativeElement as HTMLElement
    )
      .querySelector('button')!
      .click();
    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  it('keeps "Cambiar esta rúbrica" off with its reason until the server can save versions', () => {
    const change = buttons().find(button => label(button) === 'Cambiar esta rúbrica');
    expect(change?.disabled()).toBe(true);
    expect(text()).toContain('Cambiar esta rúbrica todavía no está disponible');
    show(detail(), { canChange: true });
    expect(
      buttons()
        .find(button => label(button) === 'Cambiar esta rúbrica')
        ?.disabled(),
    ).toBe(false);
  });

  it('offers "Ajustar puntajes y recalibrar" on a start that did not pass, when it can', () => {
    const adjust = vi.fn();
    fixture.componentInstance.adjustScores.subscribe(adjust);
    expect(buttons().some(button => label(button) === 'Ajustar puntajes y recalibrar')).toBe(false);
    show(detail(), { canAdjustScores: true });
    const button = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .find(
        item =>
          (item.nativeElement as HTMLElement).textContent?.trim() ===
          'Ajustar puntajes y recalibrar',
      );
    (button!.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(adjust).toHaveBeenCalledTimes(1);
    show(detail({ status: 'serverFailed' }), { canAdjustScores: true });
    expect(buttons().some(button => label(button) === 'Ajustar puntajes y recalibrar')).toBe(false);
  });

  it('shows the progress while it runs and the way to the run page only where there is one', () => {
    show(detail({ status: 'running', difference: null, progress: 40, runs: [] }));
    expect(text()).toContain('Corriendo… 40 % hecho.');
    expect(text()).toContain('Todavía no hay resultado');
    show(detail({ status: 'passed' }));
    // Activation lives in this drawer: there is no link to another run page.
    expect(document.body.querySelector('a[genericButton]')).toBeNull();
  });
});
