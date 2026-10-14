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

  it('renders Mis desafíos teóricos, Banco de preguntas, Generar con IA (HU85) and Corrección pendiente (HU36), in that order', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;
    const links = root.querySelectorAll('nav a');

    expect(links.length).toBe(4);
    expect(links[0]?.textContent?.trim()).toBe('Mis desafíos teóricos');
    expect(links[0]?.getAttribute('href')).toBe('/challenges/theoretical/quizzes');

    expect(links[1]?.textContent?.trim()).toBe('Banco de preguntas');
    expect(links[1]?.getAttribute('href')).toBe('/challenges/theoretical/bank');

    expect(links[2]?.textContent?.trim()).toBe('Generar con IA');
    expect(links[2]?.getAttribute('href')).toBe('/challenges/theoretical/generator');

    expect(links[3]?.textContent?.trim()).toBe('Corrección pendiente');
    expect(links[3]?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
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
