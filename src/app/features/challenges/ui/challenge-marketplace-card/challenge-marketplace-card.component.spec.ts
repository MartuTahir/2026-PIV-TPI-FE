import { ComponentFixture, TestBed } from '@angular/core/testing';
import { outputToObservable } from '@angular/core/rxjs-interop';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MarketplaceChallenge } from '../../types/challenge-marketplace';
import { ChallengeMarketplaceCardComponent } from './challenge-marketplace-card.component';

const challenge: MarketplaceChallenge = {
  id: 'challenge-1',
  title: 'Recursión básica',
  difficulty: 'MEDIUM',
  type: 'THEORETICAL',
  authorId: 'teacher-1',
  sourceVersion: 3,
  sharingId: 'sharing-1',
  sharedAt: '2026-10-11T15:00:00Z',
};

describe('ChallengeMarketplaceCardComponent', () => {
  let fixture: ComponentFixture<ChallengeMarketplaceCardComponent>;
  let component: ChallengeMarketplaceCardComponent;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeMarketplaceCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeMarketplaceCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challenge', challenge);
    fixture.componentRef.setInput('difficultyLabel', 'Medio');
    fixture.componentRef.setInput('sharedAtText', '11/10/2026');
    fixture.componentRef.setInput('authorName', 'Ana Paz');
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  it('does not ask for a copy while another challenge is being copied, and says it is disabled', () => {
    const requested: unknown[] = [];
    outputToObservable(component.copyRequested).subscribe(() => requested.push(true));
    fixture.componentRef.setInput('copyLocked', true);
    fixture.detectChanges();
    const copy = root.querySelector<HTMLElement>('button[genericbutton]')!;

    copy.click();

    expect(copy.getAttribute('aria-disabled')).toBe('true');
    expect(requested).toEqual([]);
  });

  it('shows the title, the theoretical type and the difficulty label', () => {
    expect(root.textContent).toContain('Recursión básica');
    const badges = Array.from(root.querySelectorAll('generic-badge')).map(badge =>
      badge.textContent?.trim(),
    );
    expect(badges).toEqual(['Teórico', 'Medio']);
  });

  it('shows the author name, the formatted date and the shared version', () => {
    const values = Array.from(root.querySelectorAll('dd')).map(value => value.textContent?.trim());
    expect(values).toEqual(['Ana Paz', '11/10/2026', '3']);
  });

  it('never shows the raw author id', () => {
    expect(root.textContent).not.toContain('teacher-1');
  });

  it('labels the author value with the translated author term', () => {
    const author = root.querySelector('dd.author')!;
    expect(author.previousElementSibling?.textContent?.trim()).toBe('Autor');
    expect(author.textContent?.trim()).toBe('Ana Paz');
  });

  it('shows the text the page resolved while the name is still loading', () => {
    fixture.componentRef.setInput('authorName', 'Cargando autor…');
    fixture.detectChanges();

    expect(root.querySelector('dd.author')?.textContent?.trim()).toBe('Cargando autor…');
  });

  it('updates the author when the page resolves the name later', () => {
    fixture.componentRef.setInput('authorName', 'Profesor no identificado');
    fixture.detectChanges();
    fixture.componentRef.setInput('authorName', 'Luis Soria');
    fixture.detectChanges();

    expect(root.querySelector('dd.author')?.textContent?.trim()).toBe('Luis Soria');
  });

  it('shows the resolved author name when provided', () => {
    fixture.componentRef.setInput('authorName', 'Ada Lovelace');
    fixture.detectChanges();

    const author = root.querySelector('dd.author')?.textContent?.trim();
    expect(author).toBe('Ada Lovelace');
  });

  it('keeps the machine-readable publication instant on the time element', () => {
    expect(root.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-11T15:00:00Z');
  });

  it('labels the article with its own heading so screen readers announce the title', () => {
    const article = root.querySelector('article')!;
    const headingId = article.getAttribute('aria-labelledby')!;
    expect(headingId).toBe('marketplace-card-challenge-1');
    expect(root.querySelector('#' + headingId)?.textContent).toContain('Recursión básica');
  });

  it('shows the practical type badge for a practical challenge', () => {
    fixture.componentRef.setInput('challenge', { ...challenge, type: 'PRACTICAL' });
    fixture.detectChanges();

    expect(root.querySelector('generic-badge')?.textContent?.trim()).toBe('Práctico');
  });

  it('uses the heading level the page asks for', () => {
    fixture.componentRef.setInput('headingLevel', 2);
    fixture.detectChanges();

    const heading = root.querySelector('[role="heading"]')!;
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.textContent).toContain('Recursión básica');
  });

  it('emits the challenge from its translated, named preview action', () => {
    let requested: MarketplaceChallenge | undefined;
    outputToObservable(component.previewRequested).subscribe(value => (requested = value));
    const previewButton = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Vista previa de Recursión básica"]',
    );

    expect(previewButton).not.toBeNull();
    previewButton?.click();

    expect(requested).toEqual(challenge);
  });

  it('shows the copy button with its translated accessible label', () => {
    const button = root.querySelector('button[genericbutton]')!;
    expect(button.textContent).toContain('Copiar');
    expect(button.getAttribute('aria-label')).toBe('Copiar desafío: Recursión básica');
  });

  it('emits copyRequested when the professor clicks copy', () => {
    let emitted = 0;
    outputToObservable(component.copyRequested).subscribe(() => emitted++);

    root.querySelector<HTMLElement>('button[genericbutton]')!.click();

    expect(emitted).toBe(1);
  });

  it('keeps the copy button focusable while showing the progress spinner', () => {
    const button = root.querySelector<HTMLElement>('button[genericbutton]')!;
    button.focus();
    fixture.componentRef.setInput('copyPhase', 'requesting');
    fixture.detectChanges();

    // The focused button stays in the DOM so keyboard users never lose their place.
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const spinner = root.querySelector('generic-spinner')!;
    expect(spinner.querySelector('span')?.getAttribute('aria-label')).toBe('Solicitando la copia…');
  });

  it('announces the pending copy with the other progress label', () => {
    fixture.componentRef.setInput('copyPhase', 'pending');
    fixture.detectChanges();

    const spinner = root.querySelector('generic-spinner')!;
    expect(spinner.querySelector('span')?.getAttribute('aria-label')).toBe('Copia en curso…');
  });

  it('clears the busy state when the copy finishes', () => {
    fixture.componentRef.setInput('copyPhase', 'requesting');
    fixture.detectChanges();
    fixture.componentRef.setInput('copyPhase', 'idle');
    fixture.detectChanges();

    expect(root.querySelector('button[genericbutton]')!.getAttribute('aria-disabled')).toBeNull();
    expect(root.querySelector('generic-spinner')).toBeNull();
  });
});
