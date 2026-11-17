import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';

import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { HelpCenterPageComponent } from './help-center-page.component';

/** Lets the router settle on any URL, so a test can put the page inside an organization. */
@Component({ template: '' })
class AnyPageComponent {}

describe('HelpCenterPageComponent', () => {
  let fixture: ComponentFixture<HelpCenterPageComponent>;
  const userRoles = signal<Role[]>(['PROFESSOR']);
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
    userRoles.set(['PROFESSOR']);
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
        {
          provide: TokenStoreService,
          useValue: { roles: userRoles },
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

  it('hides teacher guides from students even if holding configureCohortParameters capability', () => {
    userRoles.set(['STUDENT']);
    grants.set(new Set(['listOwnCohorts', 'readCourseContent', 'configureCohortParameters']));
    render();
    expect(host().textContent).not.toContain('Cómo conocer tu curso');
    expect(host().textContent).not.toContain('Cómo invitar estudiantes');
    // Student community guides are still displayed
    expect(host().querySelectorAll('.tasks li')).toHaveLength(4);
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

    // THEN: each title is followed by its own list
    const groups = Array.from(host().querySelectorAll('.task-group'));
    expect(groups.map(group => group.querySelector('.title-text')?.textContent?.trim())).toEqual([
      'Cursos y contenido',
      'Alumnos',
      'Desafíos',
      'Comunidad',
    ]);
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
    search.value = 'PAR-01';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    render();

    // THEN
    const results = Array.from(host().querySelectorAll('.tasks li')).map(li =>
      li.textContent?.trim(),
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

  it('keeps a chapter closed during a search until the search changes', () => {
    // GIVEN: an account with challenge guides, searching for one of them
    grants.set(new Set(['authorChallenges']));
    render();
    const page = fixture.componentInstance;
    page.query.set('desafío');
    const key = page.chapters()[0].key;

    // WHEN: the person closes the chapter while searching
    page.toggleChapter({ key, open: false });

    // THEN: it stays closed for that search and opens again for a new one
    expect(page.openChapterKeys().has(key)).toBe(false);
    page.query.set('crear');
    expect(page.openChapterKeys().has(key)).toBe(true);
    // AND: clearing the search goes back to the list as the person left it, which starts closed
    page.query.set('');
    expect(page.openChapterKeys().has(key)).toBe(false);
  });

  it('starts with every chapter closed, and the single button opens and closes them all', () => {
    // GIVEN: an account with challenge guides, without a search
    grants.set(new Set(['authorChallenges']));
    render();
    const page = fixture.componentInstance;
    const keys = page.chapters().map(chapter => chapter.key);

    // THEN: the list reads as an index, with no chapter open
    expect(keys.length).toBeGreaterThan(0);
    expect(page.openChapterKeys().size).toBe(0);
    expect(page.allOpen()).toBe(false);

    // WHEN: the person opens one, it stays open, and closing it leaves the list as it started
    page.toggleChapter({ key: keys[0], open: true });
    expect(page.openChapterKeys().has(keys[0])).toBe(true);
    page.toggleChapter({ key: keys[0], open: false });
    expect(page.openChapterKeys().size).toBe(0);

    // AND: the single button opens them all, then closes them all
    page.toggleAll();
    expect(page.openChapterKeys().size).toBe(keys.length);
    page.toggleAll();
    expect(page.openChapterKeys().size).toBe(0);
  });
});
