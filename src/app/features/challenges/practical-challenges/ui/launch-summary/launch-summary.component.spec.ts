import { beforeEach, describe, expect, it } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { LaunchSummaryComponent } from './launch-summary.component';
import { es } from '../../../../../core/i18n/dictionaries.testing';

const T = es.attemptLaunch.wizard;

/** A wizard that projects the waiting message and the state of the app into the summary. */
@Component({
  imports: [LaunchSummaryComponent],
  template: `
    <app-launch-summary [opening]="opening()" [showApp]="showApp()">
      <span wizardOpening data-testid="own-opening">Abriendo el intento…</span>
      <span launchStatus data-testid="own-status">Conectada</span>
    </app-launch-summary>
  `,
})
class HostComponent {
  readonly opening = signal(false);
  readonly showApp = signal(false);
}

describe('LaunchSummaryComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchSummaryComponent, HostComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(inputs: Record<string, unknown> = {}): ComponentFixture<LaunchSummaryComponent> {
    const fixture = TestBed.createComponent(LaunchSummaryComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<unknown>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function find(fixture: ComponentFixture<unknown>, id: string): HTMLElement | null {
    return el(fixture).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  }

  function button(fixture: ComponentFixture<unknown>, id: string): HTMLButtonElement | null {
    return find(fixture, id)?.querySelector('button') ?? null;
  }

  it('titles the column as the summary', () => {
    expect(el(render()).querySelector('#wizard-summary-title')?.textContent?.trim()).toBe(
      T.summary,
    );
  });

  it('shows the time left and when the deadline closes', () => {
    const fixture = render({ deadlineLeft: '6 días 23 h', deadlineClose: '04/11, 20:46' });

    expect(find(fixture, 'deadline')?.textContent).toBe('6 días 23 h');
    expect(find(fixture, 'deadline-close')?.textContent).toContain('cierra 04/11, 20:46');
  });

  it('shows the time left without a closing date when there is none', () => {
    const fixture = render({ deadlineLeft: '2 h' });

    expect(find(fixture, 'deadline')?.textContent).toBe('2 h');
    expect(find(fixture, 'deadline-close')).toBeNull();
  });

  it('shows no deadline when the attempt has none', () => {
    expect(find(render(), 'deadline')).toBeNull();
  });

  it('shows the repository as being created', () => {
    const chip = find(render({ creating: true }), 'repo-chip');

    expect(chip?.textContent).toContain(T.repoState.creating);
  });

  it('shows the repository as ready', () => {
    const chip = find(render({ repoReady: true }), 'repo-chip');

    expect(chip?.textContent).toContain(T.repoState.ready);
  });

  it('hides the repository when it is neither created nor being created', () => {
    expect(find(render(), 'repo-chip')).toBeNull();
  });

  it('writes the phrase about the repository and its tone', () => {
    const slow = find(render({ phrase: 'Tardando', phraseSlow: true }), 'forge-phrase');
    const done = find(render({ phrase: 'Listo', repoReady: true }), 'forge-phrase');

    expect(slow?.textContent?.trim()).toBe('Tardando');
    expect(slow?.classList).toContain('slow');
    expect(done?.classList).toContain('done');
    expect(done?.getAttribute('aria-live')).toBe('polite');
  });

  it('writes no phrase when there is none', () => {
    expect(find(render(), 'forge-phrase')).toBeNull();
  });

  it('lists the language, the modality and the rules of the attempt', () => {
    const fixture = render({
      language: 'Java',
      modality: 'Individual',
      facts: [{ key: 'attempts', label: 'Intentos', value: '3' }],
    });

    expect(el(fixture).querySelector('[data-fact="language"]')?.textContent).toContain('Java');
    expect(el(fixture).querySelector('[data-fact="modality"]')?.textContent).toContain(
      'Individual',
    );
    expect(el(fixture).querySelector('[data-fact="attempts"]')?.textContent).toContain('3');
  });

  it('lists what the attempt allows besides the code', () => {
    const items = el(render({ helpers: ['Ítems', 'Tutor de IA'] })).querySelectorAll('.helpers li');

    expect(Array.from(items).map(li => li.textContent)).toEqual(['Ítems', 'Tutor de IA']);
  });

  it('draws no list of helpers when there are none', () => {
    expect(el(render()).querySelector('.helpers')).toBeNull();
  });

  it('starts the levels from the statement and cannot go back from there', () => {
    const fixture = render({ isFirst: true });

    expect(find(fixture, 'wizard-next')?.textContent).toContain(T.start);
    expect(button(fixture, 'wizard-back')?.disabled).toBe(true);
  });

  it('goes ahead with "next" inside the levels', () => {
    const fixture = render();

    expect(find(fixture, 'wizard-next')?.textContent).toContain(T.next);
    expect(button(fixture, 'wizard-back')?.disabled).toBe(false);
  });

  it('cannot go ahead or skip from the last level', () => {
    const fixture = render({ isLast: true });

    expect(button(fixture, 'wizard-next')?.disabled).toBe(true);
    expect(button(fixture, 'wizard-skip')?.disabled).toBe(true);
  });

  it('tells the wizard about each button the student presses', () => {
    const fixture = render();
    const pressed: string[] = [];
    fixture.componentInstance.back.subscribe(() => pressed.push('back'));
    fixture.componentInstance.next.subscribe(() => pressed.push('next'));
    fixture.componentInstance.skip.subscribe(() => pressed.push('skip'));

    button(fixture, 'wizard-next')?.click();
    button(fixture, 'wizard-back')?.click();
    button(fixture, 'wizard-skip')?.click();

    expect(pressed).toEqual(['next', 'back', 'skip']);
  });

  it('shows the projected waiting message only while the attempt opens', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    expect(find(fixture, 'wizard-waiting')).toBeNull();

    fixture.componentInstance.opening.set(true);
    fixture.detectChanges();

    expect(
      find(fixture, 'wizard-waiting')?.querySelector('[data-testid="own-opening"]'),
    ).not.toBeNull();
    expect(el(fixture).querySelector('.side-foot')?.classList).toContain('opening');
  });

  it('shows the projected state of the app only once the attempt exists', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    expect(el(fixture).textContent).not.toContain(T.app);

    fixture.componentInstance.showApp.set(true);
    fixture.detectChanges();

    expect(el(fixture).querySelector('.facts dd [data-testid="own-status"]')).not.toBeNull();
    expect(el(fixture).textContent).toContain(T.app);
  });
});
