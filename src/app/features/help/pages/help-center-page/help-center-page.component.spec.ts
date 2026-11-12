import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';

import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { HelpCenterPageComponent } from './help-center-page.component';

/** Lets the router settle on any URL, so a test can put the page inside an organization. */
@Component({ template: '' })
class AnyPageComponent {}

describe('HelpCenterPageComponent', () => {
  let fixture: ComponentFixture<HelpCenterPageComponent>;
  const grants = signal<ReadonlySet<Capability>>(new Set());
  const params = new BehaviorSubject(convertToParamMap({}));
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = (): void => fixture.detectChanges();
  const button = (text: string): HTMLButtonElement => {
    const result = Array.from(host().querySelectorAll('button')).find(element =>
      element.textContent?.trim().includes(text),
    );
    if (!result) throw new Error(`Missing button: ${text}`);
    return result;
  };

  beforeEach(() => {
    grants.set(new Set());
    params.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [HelpCenterPageComponent],
      providers: [
        provideRouter([{ path: '**', component: AnyPageComponent }]),
        provideSpanishI18n(),
        { provide: HELP_FROM_MANUAL, useValue: false },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } },
        },
        {
          provide: PermissionsService,
          useValue: { can: (capability: Capability): boolean => grants().has(capability) },
        },
      ],
    });
    fixture = TestBed.createComponent(HelpCenterPageComponent);
  });

  it('hides guides until their capabilities are granted and reacts to changes', () => {
    render();
    expect(host().querySelector('.tasks')).toBeNull();
    grants.set(new Set(['authorChallenges']));
    render();
    expect(host().querySelector('.tasks')?.textContent).toContain('Cómo crear un desafío');
    expect(host().querySelector('.tasks')?.textContent).not.toContain('Cómo invitar un usuario');
    grants.set(new Set());
    render();
    expect(host().querySelector('.tasks')).toBeNull();
  });

  it('combines search and category filters and clears both', () => {
    grants.set(
      new Set([
        'authorChallenges',
        'listOwnCohorts',
        'readCourseContent',
        'configureCohortParameters',
      ]),
    );
    render();
    const search = host().querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'REFACToRIZACION';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    render();
    expect(host().querySelectorAll('.tasks li')).toHaveLength(1);
    fixture.componentInstance.filters.set({ category: ['courses'] });
    render();
    expect(host().querySelectorAll('.tasks li')).toHaveLength(0);
    expect(host().textContent).toContain('No encontramos una guía');
    // The bar counts the search and the category as two active filters
    button('Limpiar filtros (2)').click();
    render();
    expect(search.value).toBe('');
    expect(fixture.componentInstance.filters()).toEqual({});
    // A course, a student and a challenge guide, plus the four community ones of `readCourseContent`
    expect(host().querySelectorAll('.tasks li')).toHaveLength(7);
  });

  it('lists the tasks under the title of their category, in catalog order', () => {
    // GIVEN: an account with guides of four categories
    grants.set(
      new Set([
        'authorChallenges',
        'listOwnCohorts',
        'readCourseContent',
        'configureCohortParameters',
      ]),
    );

    // WHEN
    render();

    // THEN: one chapter per category, in catalog order, each with its own list
    expect(fixture.componentInstance.chapters().map(chapter => chapter.title)).toEqual([
      'Cursos y contenido',
      'Alumnos',
      'Desafíos',
      'Comunidad',
    ]);
    const groups = Array.from(host().querySelectorAll('.task-group'));
    expect(groups).toHaveLength(4);
    expect(groups[2].querySelector('.tasks')?.textContent).toContain('Cómo crear un desafío');
  });

  it('offers the categories of the guides in the filter of the search bar, with no cards', () => {
    // GIVEN
    grants.set(new Set(['authorChallenges', 'openBackoffice', 'manageAlertThresholds']));

    // WHEN
    render();

    // THEN
    expect(host().querySelector('generic-card')).toBeNull();
    expect(host().querySelector('app-list-filter-bar generic-filter')).not.toBeNull();
    expect(fixture.componentInstance.filterGroups()[0].options.map(option => option.label)).toEqual(
      ['Desafíos', 'Resumen y monitoreo'],
    );
  });

  describe('chapters and layouts', () => {
    const grantMany = (): void =>
      grants.set(
        new Set([
          'authorChallenges',
          'listOwnCohorts',
          'readCourseContent',
          'configureCohortParameters',
        ]),
      );

    it('shows the list layout by default and cards on request', () => {
      grantMany();
      render();
      expect(host().querySelector('.tasks')).not.toBeNull();
      expect(host().querySelector('generic-card')).toBeNull();
      fixture.componentInstance.layout.set('cards');
      render();
      expect(host().querySelector('generic-card')).not.toBeNull();
      expect(host().querySelector('.tasks')).toBeNull();
    });

    it('collapses and expands every chapter', () => {
      grantMany();
      render();
      expect(fixture.componentInstance.openChapterKeys().size).toBe(4);
      button('Contraer todo').click();
      render();
      expect(fixture.componentInstance.openChapterKeys().size).toBe(0);
      button('Expandir todo').click();
      render();
      expect(fixture.componentInstance.openChapterKeys().size).toBe(4);
    });

    it('opens a closed chapter that has a match while searching, and restores it afterwards', () => {
      grantMany();
      render();
      fixture.componentInstance.toggleChapter({ key: 'challenges', open: false });
      expect(fixture.componentInstance.openChapterKeys().has('challenges')).toBe(false);
      fixture.componentInstance.query.set('desafio');
      expect(fixture.componentInstance.openChapterKeys().has('challenges')).toBe(true);
      // A toggle while searching is not the person's choice: it must not be remembered
      fixture.componentInstance.toggleChapter({ key: 'challenges', open: true });
      fixture.componentInstance.query.set('');
      expect(fixture.componentInstance.openChapterKeys().has('challenges')).toBe(false);
    });
  });

  it('shows an unavailable state for an unknown or unauthorized article', () => {
    params.next(convertToParamMap({ article: 'unknown' }));
    render();
    expect(host().textContent).toContain('Esta guía no está disponible');
    expect(host().querySelector('article.guide')).toBeNull();
    params.next(convertToParamMap({ article: 'create-challenge' }));
    render();
    expect(host().textContent).toContain('Esta guía no está disponible');
  });

  it('explains a Backoffice screen: purpose, place, areas, what you can do and a link to it', () => {
    // GIVEN: an administrator who can open the alerts screen
    grants.set(new Set(['openBackoffice', 'manageAlertThresholds']));
    params.next(convertToParamMap({ article: 'alerts' }));

    // WHEN
    render();

    // THEN
    const guide = host().querySelector('article.guide')!;
    expect(guide.querySelector('h1')?.textContent).toContain('Alertas y umbrales');
    expect(guide.textContent).toContain('Para qué sirve:');
    expect(guide.textContent).toContain('Backoffice › Monitoreo › Alertas y umbrales');
    const headings = Array.from(guide.querySelectorAll('h2')).map(h => h.textContent?.trim());
    expect(headings).toEqual(['Qué vas a encontrar', 'Qué podés hacer']);
    expect(guide.querySelector('generic-data-list')?.textContent).toContain(
      'Umbrales configurados',
    );
    expect(guide.querySelectorAll('.steps > li h3')).toHaveLength(4);
    const open = guide.querySelector<HTMLAnchorElement>('.screen-location a');
    expect(open?.textContent).toContain('Abrir Alertas y umbrales');
    expect(open?.getAttribute('href')).toBe('/admin/alerts');
  });

  it('opens the screen inside the organization of the URL', async () => {
    // GIVEN: the help center reached as /o/tup/help
    await TestBed.inject(Router).navigateByUrl('/o/tup/help');
    grants.set(new Set(['openBackoffice', 'readParameters']));
    params.next(convertToParamMap({ article: 'parameters' }));

    // WHEN
    render();

    // THEN
    const open = host().querySelector<HTMLAnchorElement>('.screen-location a');
    expect(open?.getAttribute('href')).toBe('/o/tup/admin/parameters');
  });

  it('finds a screen guide by what its screen shows', () => {
    // GIVEN
    grants.set(new Set(['openBackoffice', 'manageAlertThresholds', 'readParameters']));
    render();
    const search = host().querySelector<HTMLInputElement>('input[type="search"]')!;

    // WHEN: a word that is only in an area of the parameters screen
    search.value = 'cohorte';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    render();

    // THEN
    const results = Array.from(host().querySelectorAll('.tasks li')).map(li =>
      li.querySelector('.title')?.textContent?.trim(),
    );
    expect(results).toEqual(['Parámetros']);
  });

  it('switches theoretical and practical instructions using the segmented control', () => {
    grants.set(new Set(['authorChallenges']));
    params.next(convertToParamMap({ article: 'create-challenge' }));
    render();
    expect(host().textContent).toContain('Abrí el editor del cuestionario');
    expect(host().textContent).not.toContain('Prepará el código inicial y los archivos');
    button('Práctico').click();
    render();
    expect(host().textContent).toContain('Prepará el código inicial y los archivos');
    expect(host().textContent).not.toContain('Abrí el editor del cuestionario');
  });
});
