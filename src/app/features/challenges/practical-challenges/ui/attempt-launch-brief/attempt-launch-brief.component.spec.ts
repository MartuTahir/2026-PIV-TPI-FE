import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { AttemptLaunchBriefComponent, LaunchBriefChip } from './attempt-launch-brief.component';

const CHIPS: readonly LaunchBriefChip[] = [
  { label: 'Java', tone: 'neutral' },
  { label: 'Básico', tone: 'success' },
];

describe('AttemptLaunchBriefComponent', () => {
  const i18n = spanishI18n();
  let fixture: ComponentFixture<AttemptLaunchBriefComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AttemptLaunchBriefComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AttemptLaunchBriefComponent);
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the challenge facts as chips', () => {
    fixture.componentRef.setInput('chips', CHIPS);
    fixture.detectChanges();

    const chips = Array.from(host().querySelectorAll('.brief__chips li'));
    expect(chips.map(chip => chip.textContent?.trim())).toEqual(['Java', 'Básico']);
  });

  it('shows chip skeletons while the facts load', () => {
    fixture.componentRef.setInput('chipsLoading', true);
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="chips-loading"]')).not.toBeNull();
    expect(host().querySelectorAll('generic-badge').length).toBe(0);
  });

  it('shows the deadline as plain text, never truncated', () => {
    fixture.componentRef.setInput('deadlineText', 'Vence en 1 día');
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="deadline"]')?.textContent?.trim()).toBe(
      'Vence en 1 día',
    );
  });

  it('shows the whole statement as written', () => {
    const statement = 'Línea 1\n\n  entrada: [2, 3, 4]';
    fixture.componentRef.setInput('statement', statement);
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="statement"]')?.textContent).toBe(statement);
  });

  it('shows a statement skeleton while it loads', () => {
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="statement-loading"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="statement"]')).toBeNull();
  });

  it('shows a non-blocking notice when the statement could not be read', () => {
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();

    expect(host().textContent).toContain(i18n.t('attemptLaunch.statementErrorBody'));
    expect(host().querySelector('[data-testid="statement"]')).toBeNull();
  });

  it('shows only the title in its row when there are no facts and no deadline', () => {
    fixture.detectChanges();

    expect(host().querySelector('.brief__chips')).toBeNull();
    expect(host().querySelector('[data-testid="deadline"]')).toBeNull();
    expect(host().querySelector('.brief__head h2')).not.toBeNull();
    expect(host().querySelector('[data-testid="statement"]')).toBeNull();
  });

  it('keeps the title, the facts and the deadline in one row above the statement', () => {
    fixture.componentRef.setInput('chips', [{ label: 'Java', tone: 'neutral' }]);
    fixture.componentRef.setInput('deadlineText', 'Plazo: mañana');
    fixture.componentRef.setInput('statement', 'Escribí un saludo.');
    fixture.detectChanges();

    const head = host().querySelector('.brief__head');
    expect(head?.querySelector('h2')).not.toBeNull();
    expect(head?.querySelector('.brief__chips')).not.toBeNull();
    expect(head?.querySelector('[data-testid="deadline"]')).not.toBeNull();
    expect(head?.contains(host().querySelector('[data-testid="statement"]'))).toBe(false);
  });
});
