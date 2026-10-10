import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceEntryDetailActionComponent } from './evidence-entry-detail-action.component';

/**
 * The detail affordance of #6437: the control must stay visible but disabled
 * when the payload is missing or erased (CON-008), and only emit when the
 * detail can actually be read.
 */
describe('EvidenceEntryDetailActionComponent', () => {
  let fixture: ComponentFixture<EvidenceEntryDetailActionComponent>;
  let component: EvidenceEntryDetailActionComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvidenceEntryDetailActionComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidenceEntryDetailActionComponent);
    component = fixture.componentInstance;
  });

  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector('button')!;

  it('disables the control when the detail is not available', () => {
    fixture.componentRef.setInput('available', false);
    fixture.detectChanges();

    expect(button().disabled).toBe(true);
  });

  it('enables the control when the detail is available', () => {
    fixture.componentRef.setInput('available', true);
    fixture.detectChanges();

    expect(button().disabled).toBe(false);
  });

  it('emits the intent when the detail is available', () => {
    fixture.componentRef.setInput('available', true);
    fixture.detectChanges();
    const emitted = vi.fn();
    component.detailRequested.subscribe(emitted);

    button().click();

    expect(emitted).toHaveBeenCalledTimes(1);
  });

  it('never emits when the detail is not available', () => {
    fixture.componentRef.setInput('available', false);
    fixture.detectChanges();
    const emitted = vi.fn();
    component.detailRequested.subscribe(emitted);

    component.onClick();

    expect(emitted).not.toHaveBeenCalled();
  });
});
