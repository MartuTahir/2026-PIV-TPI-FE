import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { TheoryNavComponent } from './theory-nav.component';

describe('TheoryNavComponent', () => {
  const render = (): {
    fixture: ComponentFixture<TheoryNavComponent>;
    component: TheoryNavComponent;
  } => {
    const fixture = TestBed.createComponent(TheoryNavComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideRouter([])],
    });
  });

  it('renders only Corrección pendiente (HU36) while Generar con IA (HU85) is hidden', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;
    const links = root.querySelectorAll('nav a');

    expect(links.length).toBe(1);
    expect(links[0]?.textContent?.trim()).toBe('Corrección pendiente');
    expect(links[0]?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
  });

  it('no longer offers the quiz list or the question bank as tabs', () => {
    const { fixture } = render();
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(
      link => link.getAttribute('href'),
    );

    expect(hrefs).not.toContain('/challenges/theoretical/quizzes');
    expect(hrefs).not.toContain('/challenges/theoretical/bank');
  });

  it('goes back to the challenge catalog without reloading the page', () => {
    const { fixture } = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    const back = (fixture.nativeElement as HTMLElement).querySelector('generic-button.back');

    expect(back?.textContent).toContain('Catálogo de desafíos');
    (back as HTMLElement).click();

    expect(navigate).toHaveBeenCalledWith(['/challenges']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('a[href="/challenges"]'),
    ).toBeNull();
  });
});
