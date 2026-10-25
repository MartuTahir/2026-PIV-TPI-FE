import { describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { disclosureToggle } from '../../../../testing/disclosure.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import wire from '../../testing/credits/professor-reservations.json';
import type { ProfessorCreditHistory } from '../../data-access/course-ai-credit.models';
import { CourseCreditHistoryComponent } from './course-credit-history.component';

describe('CourseCreditHistoryComponent', () => {
  it('separates reservations from debits, preserves unknown releases and shows USD only as reported', async () => {
    await TestBed.configureTestingModule({
      imports: [CourseCreditHistoryComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(CourseCreditHistoryComponent);
    const data = transformKeys(wire, snakeToCamel) as ProfessorCreditHistory;
    fixture.componentRef.setInput('items', data.items);
    fixture.componentRef.setInput('view', 'RESERVATIONS');
    fixture.componentRef.setInput('asOf', data.asOf);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Reserva sin cargo contabilizado');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-tabs')).toBeNull();
    expect(text).toContain('Saldo apartado');
    expect(text).not.toContain('Créditos descontados');
    const summary = disclosureToggle(
      (fixture.nativeElement as HTMLElement).querySelector('generic-disclosure'),
    );
    expect(summary).not.toBeNull();
    summary!.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin datos');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se reconstruye');
    fixture.componentInstance.mode.set('cards');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-card')).toHaveLength(
      data.items.length,
    );
  });
  it('allows continuing an empty page, emits the next action and hides retries for denied access', async () => {
    await TestBed.configureTestingModule({
      imports: [CourseCreditHistoryComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(CourseCreditHistoryComponent);
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('nextCursor', 'opaque');
    fixture.detectChanges();
    const more = vi.fn();
    fixture.componentInstance.more.subscribe(more);
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      node => node.textContent?.includes('Ver más'),
    );
    expect(button).toBeDefined();
    button!.click();
    expect(more).toHaveBeenCalledOnce();
    fixture.componentRef.setInput(
      'error',
      new HttpErrorResponse({ status: 403, error: { detail: 'PRIVATE' } }),
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No tenés acceso');
    expect(text).not.toContain('PRIVATE');
    expect(text).not.toContain('Reintentar');
  });
});
