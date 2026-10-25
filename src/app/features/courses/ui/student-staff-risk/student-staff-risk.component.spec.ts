import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';

import { ProgressBlockState, RiskProgress } from '../../data-access/student-progress.view';
import { StudentStaffRiskComponent } from './student-staff-risk.component';

const risk = (overrides: Partial<RiskProgress> = {}): RiskProgress => ({
  level: 'RED',
  previousLevel: 'YELLOW',
  trend: 'WORSENED',
  factors: [
    {
      code: 'INACTIVITY_GT_10_DAYS',
      labelKey: 'dashboard.studentProgress.staff.risk.factors.inactivityOver10Days',
    },
    { code: 'SOMETHING_NEW', labelKey: null },
  ],
  computedAt: '2026-10-21T08:30:00',
  lastActivityAt: null,
  livesExhausted: 0,
  ...overrides,
});

describe('StudentStaffRiskComponent', () => {
  let fixture: ComponentFixture<StudentStaffRiskComponent>;

  const render = (state: ProgressBlockState, value: RiskProgress | null): HTMLElement => {
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('risk', value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StudentStaffRiskComponent],
      providers: [
        provideFakeI18n({
          'dashboard.studentProgress.staff.risk.computedAt': 'Calculado el {{ date }}',
        }),
      ],
    });
    fixture = TestBed.createComponent(StudentStaffRiskComponent);
  });

  it('spells the level and how it moved instead of relying on color', () => {
    const text = render('ready', risk()).textContent ?? '';

    expect(text).toContain('dashboard.studentProgress.staff.risk.level.high');
    expect(text).toContain('dashboard.studentProgress.staff.risk.trend.worsened');
  });

  it('names a section with a heading the region points at', () => {
    const root = render('ready', risk());
    const section = root.querySelector('section');
    const heading = root.querySelector(`#${section?.getAttribute('aria-labelledby')}`);

    expect(heading?.textContent).toContain('dashboard.studentProgress.staff.risk.title');
  });

  it.each([
    ['YELLOW', 'dashboard.studentProgress.staff.risk.level.medium'],
    ['GREEN', 'dashboard.studentProgress.staff.risk.level.low'],
  ] as const)('words the %s level', (level, key) => {
    expect(render('ready', risk({ level })).textContent).toContain(key);
  });

  it('says the risk is not computed when the level is missing', () => {
    const text = render('ready', risk({ level: null, trend: 'UNKNOWN' })).textContent ?? '';

    expect(text).toContain('dashboard.studentProgress.staff.risk.level.none');
    expect(text).toContain('dashboard.studentProgress.staff.risk.trend.unknown');
  });

  it('lists the reasons, and shows the code of one the front does not know', () => {
    const items = Array.from(render('ready', risk()).querySelectorAll('li')).map(item =>
      item.textContent?.trim(),
    );

    expect(items).toEqual([
      'dashboard.studentProgress.staff.risk.factors.inactivityOver10Days',
      'SOMETHING_NEW',
    ]);
  });

  it('says there are no reasons when the classifier sent none', () => {
    const root = render('ready', risk({ factors: [] }));

    expect(root.querySelector('li')).toBeNull();
    expect(root.textContent).toContain('dashboard.studentProgress.staff.risk.noFactors');
  });

  it('shows the instant the risk was computed in a fixed numeric format', () => {
    expect(render('ready', risk()).textContent).toContain('21/10/2026 08:30');
  });

  it('shows the empty state when Backoffice has no risk for the student', () => {
    const text = render('empty', null).textContent ?? '';

    expect(text).toContain('dashboard.studentProgress.staff.risk.empty');
  });

  it('shows a loading state without content', () => {
    const root = render('loading', null);

    expect(root.querySelector('generic-skeleton')).not.toBeNull();
    expect(root.querySelector('generic-badge')).toBeNull();
  });

  it('offers a retry on error and asks the page to reload', () => {
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => (retries += 1));
    const root = render('error', null);

    root
      .querySelector('generic-button button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(root.textContent).toContain('dashboard.studentProgress.errorTitle');
    expect(retries).toBe(1);
  });
});
