import { describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../../../core/i18n';

import { CourseBudgetEditorComponent } from './course-budget-editor.component';

describe('CourseBudgetEditorComponent', () => {
  let fixture: ComponentFixture<CourseBudgetEditorComponent>;

  function setup(): void {
    TestBed.configureTestingModule({
      imports: [CourseBudgetEditorComponent],
      providers: [provideFakeI18n()],
    });
    fixture = TestBed.createComponent(CourseBudgetEditorComponent);
    fixture.componentRef.setInput('initialTotal', '10.0000');
    fixture.detectChanges();
  }
  async function review(total: string, reason: string): Promise<ReturnType<typeof vi.fn>> {
    const reviewed = vi.fn();
    fixture.componentInstance.reviewed.subscribe(reviewed);
    fixture.componentInstance.draft.set({ totalUsd: total, reason });
    fixture.detectChanges();
    fixture.componentInstance.review(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    return reviewed;
  }

  it('starts from the current total as typed, empty when there is none, and titles by state', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.draft().totalUsd).toBe('10,00');
    expect(host.querySelector('h3')?.textContent).toContain(
      'admin.aiConsumption.credits.budget.configure',
    );
    expect(host.textContent).toContain('admin.aiConsumption.credits.budget.totalHint');
    expect(host.querySelector('textarea')).toBeNull();
    fixture.componentRef.setInput('configured', true);
    fixture.componentRef.setInput('initialTotal', '0.0000');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft().totalUsd).toBe('');
    expect(host.querySelector('h3')?.textContent).toContain(
      'admin.aiConsumption.credits.budget.modify',
    );
  });

  it('emits exact normalized strings, including zero and the maximum accepted amount', async () => {
    setup();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('requiredLegend');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('8 dígitos');
    const reviewed = await review('99999999.9999', ' Autorizado ');
    expect(reviewed).toHaveBeenCalledWith({ totalUsd: '99999999.9999', reason: 'Autorizado' });
    const zero = await review('0', 'Sin presupuesto');
    expect(zero).toHaveBeenCalledWith({ totalUsd: '0.0000', reason: 'Sin presupuesto' });
    const comma = await review('1,5', 'Nuevo importe');
    expect(comma).toHaveBeenCalledWith({ totalUsd: '1.5000', reason: 'Nuevo importe' });
  });

  it.each([
    ['-1', 'Motivo'],
    ['100000000', 'Motivo'],
    ['1.00001', 'Motivo'],
    ['1,234', 'Motivo'],
    ['1e2', 'Motivo'],
    ['1.00', '   '],
    ['1.00', 'x'.repeat(501)],
  ])('does not emit invalid amount/reason %s', async (amount, reason) => {
    setup();
    expect(await review(amount, reason)).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-invalid="true"]'),
    ).not.toBeNull();
  });

  it('leaves invalid submit enabled so the user can discover validation, but blocks sending while locked', async () => {
    setup();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      )?.disabled,
    ).toBe(false);
    fixture.componentRef.setInput('locked', true);
    fixture.detectChanges();
    expect(await review('15', 'Motivo')).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      )?.disabled,
    ).toBe(true);
  });

  it('reports unsaved work and retains the draft when the owner locks the form for review', () => {
    setup();
    const dirty = vi.fn();
    fixture.componentInstance.dirtyChange.subscribe(dirty);
    fixture.componentInstance.draft.set({ totalUsd: '15.0000', reason: 'Ampliar' });
    fixture.detectChanges();
    expect(dirty).toHaveBeenLastCalledWith(true);
    fixture.componentRef.setInput('locked', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()).toEqual({ totalUsd: '15.0000', reason: 'Ampliar' });
  });

  it('preserves the entered amount and reason when the language changes', async () => {
    setup();
    const draft = { totalUsd: '15,50', reason: 'Ampliar presupuesto' };
    fixture.componentInstance.draft.set(draft);
    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()).toEqual(draft);
    expect(fixture.componentInstance.dirty()).toBe(true);
    expect(await review(draft.totalUsd, draft.reason)).toHaveBeenCalledWith({
      totalUsd: '15.5000',
      reason: draft.reason,
    });
  });
});
