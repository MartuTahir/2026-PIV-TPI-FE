import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { HelpFeatureDetail } from '../../data-access/help-manual.models';
import { HelpArticleComponent } from './help-article.component';

const detail = (overrides: Partial<HelpFeatureDetail> = {}): HelpFeatureDetail => ({
  number: '12.3',
  title: 'Revisar las alertas activas',
  purpose: 'Lista las alertas.',
  group: { number: 12, title: 'Monitoreo' },
  manual: { audience: 'ADMIN', version: 3, activatedAt: '2026-11-08T14:02:11Z' },
  location: ['Menú lateral', 'Monitoreo'],
  blocks: [
    {
      type: 'ERRORES',
      label: '',
      page: 5,
      items: [{ label: 'Reversibilidad', text: 'No.', children: [] }],
    },
    {
      type: 'LOGICA',
      label: '',
      page: 4,
      items: [{ label: 'Previas', text: 'Rol.', children: [] }],
    },
  ],
  references: [{ number: '12.2', title: 'Configurar umbrales' }],
  ...overrides,
});

describe('HelpArticleComponent', () => {
  let fixture: ComponentFixture<HelpArticleComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = (guide: HelpFeatureDetail, screenPath: string | null = null): void => {
    fixture.componentRef.setInput('guide', guide);
    fixture.componentRef.setInput('screenPath', screenPath);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HelpArticleComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(HelpArticleComponent);
  });

  it('orders the blocks as the SDD asks and leaves out the missing ones in body and index', () => {
    render(detail());
    const headings = Array.from(host().querySelectorAll('app-help-block h2')).map(h =>
      h.textContent?.trim(),
    );
    expect(headings[0]).toBe('Cómo funciona');
    expect(headings).toHaveLength(2);
    expect(host().querySelectorAll('nav a')).toHaveLength(2);
  });

  it('hides the open-screen button without a route and shows it with one', () => {
    render(detail());
    expect(host().textContent).not.toContain('Abrir la pantalla');
    render(detail(), '/admin/alerts');
    expect(host().textContent).toContain('Abrir la pantalla');
  });

  it('links related guides to ?article=<number> and names the source', () => {
    render(detail());
    expect(host().textContent).toContain('12.2 · Configurar umbrales');
    expect(host().textContent).toContain('Manual de administradores, sección 12.3');
  });

  it('moves the focus to the title when a guide opens and when another one replaces it', () => {
    document.body.appendChild(host());
    render(detail());
    expect(document.activeElement).toBe(host().querySelector('h1'));
    (document.activeElement as HTMLElement).blur();
    render(detail({ number: '12.2', title: 'Configurar umbrales' }));
    expect(document.activeElement?.textContent).toContain('Configurar umbrales');
    host().remove();
  });
});
