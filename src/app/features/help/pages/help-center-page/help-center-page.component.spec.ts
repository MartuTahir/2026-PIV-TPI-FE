import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { HelpCenterPageComponent } from './help-center-page.component';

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
        provideRouter([]),
        provideSpanishI18n(),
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
    button('Cursos y contenido').click();
    render();
    expect(host().querySelectorAll('.tasks li')).toHaveLength(0);
    expect(host().textContent).toContain('No encontramos una guía');
    button('Mostrar todas las guías').click();
    render();
    expect(search.value).toBe('');
    expect(host().querySelectorAll('.tasks li')).toHaveLength(3);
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
