import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericDataList, GenericDrawer } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RunDetail, RunDetailDrawerComponent } from './run-detail-drawer.component';

const detail = (overrides: Partial<RunDetail> = {}): RunDetail => ({
  id: 'r1',
  status: 'notPassed',
  rubric: 'Entrega TP1 · v2',
  date: '31/10 12:00',
  difference: 7.4,
  progress: 100,
  caseCount: 3,
  criteria: ['Claridad', 'Corrección'],
  byCriterion: [
    { key: 'correccion', name: 'Corrección', points: 12 },
    { key: 'claridad', name: 'Claridad', points: 3 },
  ],
  byCase: [
    { caseId: 'a', teacher: 20, evaluator: 35, difference: 15, tone: 'warning' },
    { caseId: 'b', teacher: 90, evaluator: 88, difference: -2, tone: 'success' },
  ],
  runLink: ['/courses', 'c1', 'ai-consumption', 'calibration', 'runs', 'r1'],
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

  it('lists the facts, the distance per criterion and case by case', () => {
    const facts = fixture.debugElement.query(By.directive(GenericDataList))
      .componentInstance as GenericDataList;
    expect(facts.items().map(item => [item.label, item.value])).toEqual([
      ['Diferencia con tus notas', '7,4 puntos'],
      ['Máximo para aprobar', '5 puntos'],
      ['Casos de prueba', 3],
      ['Criterios', '2 (Claridad, Corrección)'],
    ]);
    const bars = [...document.body.querySelectorAll<HTMLElement>('.bar-row')];
    expect(bars.map(bar => bar.dataset['tone'])).toEqual(['danger', 'success']);
    expect(bars[0].querySelector<HTMLElement>('.fill')?.style.width).toBe('40%');
    expect(text()).toContain('El que más se alejó de tus notas: «Corrección» (12 puntos).');
    expect(text()).toContain('+15');
    expect(text()).toContain('-2');
  });

  it('uses the singular only for exactly one point and names the table once', () => {
    show(detail({ difference: 1, byCriterion: [{ key: 'a', name: 'A', points: 1 }] }));
    expect(text()).toContain('1 punto');
    expect(text()).not.toContain('1 puntos');
    const heading = 'Tu nota y la del evaluador, caso por caso';
    expect(text().split(heading).length - 1).toBe(1);
    show(detail({ difference: 1.5, byCriterion: [{ key: 'a', name: 'A', points: 0 }] }));
    expect(text()).toContain('1,5 puntos');
    expect(text()).toContain('0 puntos');
  });

  it('shows every run supplied by the stability group', () => {
    show(
      detail({
        runs: [
          { id: 'a', status: 'passed' },
          { id: 'b', status: 'running' },
          { id: 'c', status: 'notPassed' },
        ],
      }),
    );
    expect(text()).toContain('Corrida 1 de 3');
    expect(text()).toContain('Corrida 2 de 3');
    expect(text()).toContain('Corrida 3 de 3');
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

  it('shows the progress while it runs and the way to the run page once it passed', () => {
    show(
      detail({ status: 'running', difference: null, progress: 40, byCriterion: [], byCase: [] }),
    );
    expect(text()).toContain('Corriendo… 40 % hecho.');
    expect(text()).toContain('Todavía no hay resultado');
    show(detail({ status: 'passed' }));
    const link = document.body.querySelector<HTMLAnchorElement>('a[genericButton]');
    expect(link?.textContent).toContain('Ver la corrida completa');
    expect(link?.getAttribute('href')).toBe('/courses/c1/ai-consumption/calibration/runs/r1');
  });
});
