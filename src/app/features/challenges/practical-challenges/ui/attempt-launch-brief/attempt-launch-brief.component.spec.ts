import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { AttemptLaunchBriefComponent } from './attempt-launch-brief.component';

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

  it('titles the statement section', () => {
    fixture.detectChanges();

    const section = host().querySelector('section');
    expect(section?.getAttribute('aria-labelledby')).toBe('launch-brief-title');
    expect(host().querySelector('#launch-brief-title')?.textContent?.trim()).toBe(
      i18n.t('attemptLaunch.statementTitle'),
    );
  });

  it('shows the deadline as plain text, never truncated, after its label', () => {
    fixture.componentRef.setInput('deadlineText', 'Vence en 1 día');
    fixture.detectChanges();

    expect(host().querySelector('.brief-deadline')?.textContent).toContain(
      i18n.t('attemptLaunch.deadlineLabel'),
    );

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

  it('omits the deadline and the statement when there are none', () => {
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="deadline"]')).toBeNull();
    expect(host().querySelector('[data-testid="statement"]')).toBeNull();
  });
});
