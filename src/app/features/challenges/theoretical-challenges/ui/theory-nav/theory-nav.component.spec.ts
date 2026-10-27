import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';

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
      providers: [provideSpanishI18n(), provideRouter([{ path: '**', children: [] }])],
    });
  });

  it('renders correction, recalculation conflicts and integrity review, without the generator of one course (HU120)', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;
    const links = root.querySelectorAll('nav a');

    expect(links.length).toBe(3);
    expect(links[0]?.textContent?.trim()).toBe('Corrección pendiente');
    expect(links[0]?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
    expect(links[1]?.textContent?.trim()).toBe('Conflictos de recálculo');
    expect(links[1]?.getAttribute('href')).toBe('/challenges/theoretical/recalculation-conflicts');
    expect(links[2]?.textContent?.trim()).toBe('Revisión de integridad');
    expect(links[2]?.getAttribute('href')).toBe('/challenges/theoretical/integrity');
  });

  it('no longer offers the quiz list or the question bank as tabs', () => {
    const { fixture } = render();
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(
      link => link.getAttribute('href'),
    );

    expect(hrefs).not.toContain('/challenges/theoretical/quizzes');
    expect(hrefs).not.toContain('/challenges/theoretical/bank');
  });

  it('marks the entry point of the current page with aria-current', async () => {
    const { fixture } = render();
    await TestBed.inject(Router).navigateByUrl('/challenges/theoretical/corrections');
    fixture.detectChanges();
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'nav a[aria-current="page"]',
    );
    expect(current.length).toBe(1);
    expect(current[0]?.textContent?.trim()).toBe('Corrección pendiente');
  });

  it('has no back link of its own: the breadcrumb goes up to the catalog', () => {
    const { fixture } = render();

    expect((fixture.nativeElement as HTMLElement).querySelector('generic-back-link')).toBeNull();
  });
});
