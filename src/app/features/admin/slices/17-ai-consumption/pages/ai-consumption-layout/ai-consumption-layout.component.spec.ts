import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { AiConsumptionLayoutComponent } from './ai-consumption-layout.component';

@Component({ selector: 'app-dummy-screen', template: '<p class="screen">Pantalla</p>' })
class DummyScreenComponent {}

describe('AiConsumptionLayoutComponent', () => {
  let fixture: ComponentFixture<AiConsumptionLayoutComponent>;
  let router: Router;

  async function renderAt(url: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [AiConsumptionLayoutComponent],
      providers: [
        provideRouter([{ path: '**', component: DummyScreenComponent }]),
        provideSpanishI18n(),
      ],
    });
    router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(AiConsumptionLayoutComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const tabs = (host: HTMLElement): HTMLButtonElement[] =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const tabName = (tab: HTMLElement): string => (tab.textContent ?? '').replace(/\s+/g, ' ').trim();
  const selected = (host: HTMLElement): string[] =>
    tabs(host)
      .filter(tab => tab.getAttribute('aria-selected') === 'true')
      .map(tabName);

  it('shows one sub-tab per screen, in order, inside a named navigation', async () => {
    const host = await renderAt('/admin/llm/consumption');

    expect(tabs(host).map(tabName)).toEqual([
      'Resumen',
      'Saldo por proveedor',
      'Dominios',
      'Evolución',
      'Usuarios y cursos',
    ]);
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Pantallas del consumo de IA',
    );
  });

  it('selects the summary on the route of the tab', async () => {
    const host = await renderAt('/admin/llm/consumption');

    expect(selected(host)).toEqual(['Resumen']);
  });

  it('keeps Dominios selected on the detail of a domain', async () => {
    const host = await renderAt('/admin/llm/consumption/domains/rag');

    expect(selected(host)).toEqual(['Dominios']);
  });

  it('renders the routed screen as the panel of the selected sub-tab', async () => {
    const host = await renderAt('/admin/llm/consumption/timeseries');
    const active = tabs(host).find(tab => tab.getAttribute('aria-selected') === 'true');
    const panel = host.querySelector('[role="tabpanel"]');

    expect(panel?.querySelector('.screen')).not.toBeNull();
    expect(panel?.getAttribute('aria-labelledby')).toBe(active?.id);
    expect(active?.getAttribute('aria-controls')).toBe(panel?.id);
  });

  it('opens a screen when its sub-tab is clicked', async () => {
    const host = await renderAt('/admin/llm/consumption');

    tabs(host)
      .find(tab => tabName(tab) === 'Saldo por proveedor')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/admin/llm/consumption/providers');
    expect(selected(host)).toEqual(['Saldo por proveedor']);
  });
});
