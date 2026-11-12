import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingPlanSummaryComponent } from './grading-plan-summary.component';

describe('GradingPlanSummaryComponent', () => {
  let fixture: ComponentFixture<GradingPlanSummaryComponent>;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const adjust = (): HTMLButtonElement | undefined =>
    [...root().querySelectorAll<HTMLButtonElement>('app-plan-total button')].find(button =>
      button.textContent?.includes('Ajustar a 100'),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanSummaryComponent);
    fixture.componentRef.setInput('threshold', 60);
    fixture.componentRef.setInput('parts', [
      { key: 'item:correctness', label: 'Corrección', value: 60, tone: 0 },
      { key: 'item:style', label: 'Estilo', value: 30, tone: 2 },
    ]);
  });

  it('offers "Ajustar a 100 %" whenever the total is not 100, even with auto-balance on', () => {
    fixture.componentRef.setInput('total', 90);
    fixture.detectChanges();
    expect(fixture.componentInstance.autoBalance()).toBe(true);
    expect(adjust()).toBeTruthy();

    let adjusted = 0;
    fixture.componentInstance.adjust.subscribe(() => adjusted++);
    adjust()?.click();
    expect(adjusted).toBe(1);
  });

  it('has nothing to adjust when the total is 100', () => {
    fixture.componentRef.setInput('total', 100);
    fixture.detectChanges();
    expect(adjust()).toBeUndefined();
  });

  describe('saving as a template', () => {
    const buttons = (): HTMLButtonElement[] => [
      ...root().querySelectorAll<HTMLButtonElement>('section button'),
    ];
    const byLabel = (label: string): HTMLButtonElement | undefined =>
      buttons().find(button => button.textContent?.trim() === label);

    it('shows a visible button right above the simulation, in the same block', () => {
      fixture.componentRef.setInput('total', 100);
      fixture.detectChanges();
      const save = byLabel('Guardar como plantilla');
      const simulate = byLabel('Probar con un estudiante de ejemplo');
      expect(save).toBeTruthy();
      expect(simulate).toBeTruthy();
      expect(save?.closest('section')).toBe(simulate?.closest('section'));
      expect(
        save!.compareDocumentPosition(simulate!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(save?.disabled).toBe(false);
      expect(root().querySelector('#grading-plan-template-reason')).toBeNull();
      expect(save?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('emits the same menu id the dropdown entry used', () => {
      fixture.detectChanges();
      const picked: string[] = [];
      fixture.componentInstance.menuSelect.subscribe(id => picked.push(id));
      byLabel('Guardar como plantilla')?.click();
      expect(picked).toEqual(['saveTemplate']);
    });

    it('is disabled and describes why when the plan cannot be saved', () => {
      fixture.componentRef.setInput('templateDisabled', true);
      fixture.componentRef.setInput('templateReason', 'Corregí los problemas del plan.');
      fixture.detectChanges();
      const save = byLabel('Guardar como plantilla');
      expect(save?.disabled).toBe(true);
      const reason = root().querySelector('#grading-plan-template-reason');
      expect(reason?.textContent).toContain('Corregí los problemas del plan.');
      expect(save?.getAttribute('aria-describedby')).toBe('grading-plan-template-reason');
    });

    it('does not put the save entry in the kebab menu', () => {
      fixture.componentRef.setInput('menuItems', [
        { id: 'manageTemplates', label: 'Administrar mis plantillas' },
      ]);
      fixture.detectChanges();
      expect(root().querySelector('.title')?.textContent).not.toContain('Guardar como plantilla');
    });
  });

  it('puts the passing grade back to the stored one after an empty commit', () => {
    fixture.componentRef.setInput('total', 100);
    fixture.detectChanges();
    const changes: number[] = [];
    fixture.componentInstance.thresholdChange.subscribe(value => changes.push(value));
    const input = root().querySelector<HTMLInputElement>('.pass input')!;
    input.value = '';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(changes).toEqual([]);
    expect(input.value).toBe('60');
  });
});
