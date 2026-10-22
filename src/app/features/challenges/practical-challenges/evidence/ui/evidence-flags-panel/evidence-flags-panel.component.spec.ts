import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceFlag } from '../../evidence-panel.models';
import { EvidenceFlagsPanelComponent } from './evidence-flags-panel.component';

/**
 * The flags panel of DSH-005: it states once that flags prompt review and are
 * never findings, and an unknown code receives a human fallback.
 */
describe('EvidenceFlagsPanelComponent', () => {
  let fixture: ComponentFixture<EvidenceFlagsPanelComponent>;
  let component: EvidenceFlagsPanelComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvidenceFlagsPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidenceFlagsPanelComponent);
    component = fixture.componentInstance;
  });

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('always states that flags are not findings, even with no flags', () => {
    fixture.componentRef.setInput('flags', []);
    fixture.detectChanges();

    expect(text()).toContain('No son hallazgos');
  });

  it('shows the empty state when there are no flags', () => {
    fixture.componentRef.setInput('flags', []);
    fixture.detectChanges();

    expect(text()).toContain('Sin señales');
  });

  it('renders a known flag with its human text', () => {
    fixture.componentRef.setInput('flags', [
      { code: 'CHAIN_BREAK', severity: 'REVIEW', evidenceEventIds: ['evt-1'], detail: null },
    ] satisfies EvidenceFlag[]);
    fixture.detectChanges();

    expect(text()).not.toContain('CHAIN_BREAK');
    expect(text()).toContain('La cadena de eventos no cierra');
  });

  it('renders an unknown flag using the safe translated fallback', () => {
    fixture.componentRef.setInput('flags', [
      { code: 'SOME_FUTURE_FLAG', severity: 'REVIEW', evidenceEventIds: [], detail: null },
    ] satisfies EvidenceFlag[]);
    fixture.detectChanges();

    expect(text()).not.toContain('SOME_FUTURE_FLAG');
    expect(text()).toContain('Información no clasificada');
  });

  it('never exposes an unknown flag code as a label', () => {
    expect(component.label('SOME_FUTURE_FLAG')).toBe('Información no clasificada');
  });

  it('emits the clicked flag', () => {
    const flag: EvidenceFlag = {
      code: 'CLOCK_SKEW',
      severity: 'REVIEW',
      evidenceEventIds: ['evt-1'],
      detail: null,
    };
    fixture.componentRef.setInput('flags', [flag]);
    fixture.detectChanges();
    const emitted: EvidenceFlag[] = [];
    component.flagClicked.subscribe(value => emitted.push(value));

    component.onFlagClick(flag);

    expect(emitted).toEqual([flag]);
  });
});
