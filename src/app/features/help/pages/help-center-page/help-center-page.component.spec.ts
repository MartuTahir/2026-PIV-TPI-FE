import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { HelpCenterPageComponent } from './help-center-page.component';

describe('HelpCenterPageComponent (catalog view)', () => {
  let fixture: ComponentFixture<HelpCenterPageComponent>;
  const params = new BehaviorSubject(convertToParamMap({}));
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = (): void => fixture.detectChanges();

  beforeEach(() => {
    globalThis.localStorage?.clear();
    params.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [HelpCenterPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: HELP_FROM_MANUAL, useValue: false },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } },
        },
        { provide: PermissionsService, useValue: { can: (): boolean => false } },
      ],
    });
    fixture = TestBed.createComponent(HelpCenterPageComponent);
  });

  it('shows the hero, four guides in cards view by default and the footer summary', () => {
    render();

    expect(host().querySelector('.hero h1')?.textContent).toContain('¿En qué te podemos ayudar?');
    expect(host().querySelector('.hero-subtitle')?.textContent).toContain(
      'Guías paso a paso, organizadas según lo que necesitás hacer.',
    );
    expect(host().querySelector('.guides-label')?.textContent).toContain('Guías');
    expect(host().querySelector('.guides-count')?.textContent).toContain('4');
    expect(host().querySelectorAll('app-help-guide-card')).toHaveLength(4);
    expect(host().querySelector('.showing')?.textContent).toContain('Mostrando 1–4 de 4 guías');
  });

  it('toggles between cards and list views', () => {
    render();
    expect(host().querySelectorAll('app-help-guide-card')).toHaveLength(4);
    expect(host().querySelectorAll('app-help-guide-row')).toHaveLength(0);

    fixture.componentInstance.setCatalogView('list');
    render();

    expect(host().querySelectorAll('app-help-guide-card')).toHaveLength(0);
    expect(host().querySelectorAll('app-help-guide-row')).toHaveLength(4);
  });

  it('filters guides by title and description and updates the count and summary', async () => {
    render();
    const search = host().querySelector<HTMLInputElement>('input[type="search"], input')!;
    search.value = 'reportar';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    render();
    await new Promise(resolve => setTimeout(resolve, 300));
    render();

    expect(fixture.componentInstance.catalogFiltered().length).toBe(1);
    expect(host().querySelector('.guides-count')?.textContent).toContain('1');
    expect(host().querySelector('.showing')?.textContent).toContain('Mostrando 1–1 de 1 guías');

    search.value = 'zzzz-no-match';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    render();
    await new Promise(resolve => setTimeout(resolve, 300));
    render();

    expect(host().textContent).toContain('No encontramos guías para tu búsqueda');
  });

  it('paginates results and changes page size', () => {
    render();
    const component = fixture.componentInstance;
    component.catalogPageSize.set(2);
    render();

    expect(component.catalogVisible().length).toBe(2);
    expect(host().querySelector('.showing')?.textContent).toContain('Mostrando 1–2 de 4 guías');

    component.catalogPage.set(1);
    render();

    expect(component.catalogVisible().length).toBe(2);
    expect(host().querySelector('.showing')?.textContent).toContain('Mostrando 3–4 de 4 guías');
  });

  it('shows loading skeletons and error state', () => {
    const component = fixture.componentInstance;
    component.catalogLoading.set(true);
    render();
    expect(host().querySelectorAll('generic-skeleton').length).toBeGreaterThan(0);

    component.catalogLoading.set(false);
    component.catalogLoadError.set(true);
    render();
    expect(host().textContent).toContain('No pudimos cargar las guías');
  });
});
