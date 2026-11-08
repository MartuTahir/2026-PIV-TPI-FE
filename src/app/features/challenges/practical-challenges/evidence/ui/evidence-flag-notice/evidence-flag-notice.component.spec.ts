import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceFlag } from '../../evidence-panel.models';
import { EvidenceFlagNoticeComponent } from './evidence-flag-notice.component';

describe('EvidenceFlagNoticeComponent', () => {
  let fixture: ComponentFixture<EvidenceFlagNoticeComponent>;

  const render = (flags: EvidenceFlag[]): HTMLElement => {
    fixture.componentRef.setInput('flags', flags);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(EvidenceFlagNoticeComponent);
  });

  it('counts the signals to review and names their kinds, without listing each one', () => {
    const flag = (code: string): EvidenceFlag => ({
      code,
      severity: 'WARN',
      evidenceEventIds: ['e1'],
      detail: null,
    });
    const root = render([flag('EXTERNAL_PASTE'), flag('EXTERNAL_PASTE'), flag('LARGE_INSERTION')]);
    expect(root.textContent).toContain('3 señales');
    expect(root.textContent).toContain('×2');
    expect(root.querySelectorAll('li').length).toBe(0);
  });

  it('asks for the trail filtered to the flagged events', () => {
    let asked = 0;
    fixture.componentInstance.flaggedRequested.subscribe(() => (asked += 1));
    const root = render([
      { code: 'EXTERNAL_PASTE', severity: 'WARN', evidenceEventIds: ['e1'], detail: null },
    ]);
    root.querySelector('button')?.click();
    expect(asked).toBe(1);
    expect(root.textContent).toContain('Ver solo los eventos marcados');
  });

  it('stays out of the way when there is nothing to review, even with technical notes', () => {
    const root = render([
      { code: 'CLOCK_SKEW', severity: 'INFO', evidenceEventIds: ['e1'], detail: null },
    ]);
    expect(root.querySelector('generic-callout')).toBeNull();
  });
});
