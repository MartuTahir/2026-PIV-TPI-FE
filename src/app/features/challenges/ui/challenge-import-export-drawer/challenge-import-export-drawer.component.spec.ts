import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeCreateFormValues } from '../../utils/challenge-import-export.util';
import { ChallengeImportExportDrawerComponent } from './challenge-import-export-drawer.component';

const initial: ChallengeCreateFormValues = {
  title: 'Desafío actual',
  description: 'Descripción actual',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 1,
  approvalThreshold: 60,
  opensDate: null,
  opensTime: null,
  dueDate: null,
  dueTime: null,
  practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
  language: 'JAVA',
  timeLimitMinutes: null,
  onTimeLimit: null,
  gradingMode: 'AUTOMATIC',
  itemsAllowed: true,
  scoreRounding: 'HALF_UP',
  coins: 20,
  xpMultiplier: 1,
  tutorEnabled: false,
  evaluatorEnabled: false,
};
const catalogs = {
  modalities: ['ALGORITHMS_WITH_AUTOMATIC_TESTS'],
  languages: ['JAVA'],
  xpByDifficulty: { easy: 10, medium: 20, hard: 30 },
};
const valid = {
  format: 'tpi.challenge-create/v1',
  title: 'Nuevo desafío',
  description: 'Una descripción',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 2,
  approvalThreshold: 70,
  opensDate: null,
  opensTime: null,
  dueDate: null,
  dueTime: null,
  practical: { language: 'JAVA', practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS' },
  settings: {
    timeLimitMinutes: null,
    onTimeLimit: null,
    gradingMode: 'AUTOMATIC',
    itemsAllowed: true,
    scoreRounding: 'HALF_UP',
    coins: 20,
    xpPoints: null,
  },
};

describe('ChallengeImportExportDrawerComponent', () => {
  let fixture: ComponentFixture<ChallengeImportExportDrawerComponent>;
  let component: ChallengeImportExportDrawerComponent;
  const setup = async (): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [ChallengeImportExportDrawerComponent],
      providers: [provideSpanishI18n(), provideHttpClient()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeImportExportDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('formValue', initial);
    fixture.componentRef.setInput('catalogs', catalogs);
    fixture.detectChanges();
  };
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const button = (name: string): HTMLButtonElement | undefined =>
    [...root().querySelectorAll('button')].find((item: HTMLButtonElement) =>
      item.textContent.includes(name),
    );

  it('shows error rows and never applies invalid JSON', async () => {
    await setup();
    const emit = vi.spyOn(component.apply, 'emit');
    component.onJsonChange('{nope');
    component.review();
    fixture.detectChanges();
    expect(root().textContent).toContain('El contenido no es un JSON válido.');
    expect(root().textContent).toContain('✕');
    expect(button('Aplicar al formulario')).toBeUndefined();
    component.applyImport();
    expect(emit).not.toHaveBeenCalled();
  });

  it('reviews valid data, applies once, and requests closing', async () => {
    await setup();
    const apply = vi.spyOn(component.apply, 'emit');
    const close = vi.spyOn(component.openChange, 'emit');
    component.onJsonChange(JSON.stringify(valid));
    component.review();
    fixture.detectChanges();
    expect(component.changes().some(change => change.label === 'Título')).toBe(true);
    expect(
      component
        .changes()
        .some(change => change.current === 'Desafío actual' && change.next === 'Nuevo desafío'),
    ).toBe(true);
    component.applyImport();
    component.applyImport();
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nuevo desafío' }));
    expect(close).toHaveBeenCalledWith(false);
  });

  it('keeps warnings visible without blocking apply', async () => {
    await setup();
    fixture.componentRef.setInput('catalogs', {
      ...catalogs,
      languages: [],
      retiredLanguages: ['JAVA'],
    });
    component.onJsonChange(JSON.stringify(valid));
    component.review();
    fixture.detectChanges();
    expect(root().textContent).toContain('El lenguaje importado está retirado');
    expect(button('Aplicar al formulario')).toBeTruthy();
  });

  it('loads the built-in sample and displays its validation report', async () => {
    await setup();
    component.tryExample();
    fixture.detectChanges();
    expect(component.rawJson()).toContain('Pila con arreglos');
    expect(component.result()?.ok).toBe(true);
    expect(component.fileName()).toBe('ejemplo.json');
  });

  it('supports arrow, Home, and End tab navigation', async () => {
    await setup();
    const event = (key: string): KeyboardEvent =>
      new KeyboardEvent('keydown', { key, cancelable: true });
    const right = event('ArrowRight');
    component.onTabKeydown(right, 'load');
    expect(right.defaultPrevented).toBe(true);
    expect(component.activeTab()).toBe('ai');
    component.onTabKeydown(event('End'), 'ai');
    expect(component.activeTab()).toBe('save');
    component.onTabKeydown(event('ArrowRight'), 'save');
    expect(component.activeTab()).toBe('load');
    component.onTabKeydown(event('Home'), 'save');
    expect(component.activeTab()).toBe('load');
  });

  it('exports an ASCII slug for accented titles', async () => {
    await setup();
    fixture.componentRef.setInput('formValue', { ...initial, title: 'Desafío de inserción' });
    fixture.detectChanges();
    expect(component.exported().filename).toBe('desafio-de-insercion.json');
    expect(root().textContent).toContain('desafio-de-insercion.json');
  });
});
