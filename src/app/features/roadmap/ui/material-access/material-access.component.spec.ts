import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { NodeMaterial } from '../../data-access/roadmap/roadmap.models';
import { MaterialAccessComponent } from './material-access.component';

const NOW = Date.parse('2026-06-01T12:00:00Z');

const PUBLISHED: NodeMaterial = {
  contentId: 'c-1',
  status: 'published',
  title: 'Guía de la unidad',
  type: 'FILE',
  accessUrl: 'https://files.example/guide?sig=abc',
  accessUrlExpiresAt: '2026-06-01T13:00:00Z',
};

function setup(
  material: NodeMaterial | undefined,
  extra: { failed?: boolean } = {},
): { fixture: ComponentFixture<MaterialAccessComponent>; root: HTMLElement } {
  const fixture = TestBed.createComponent(MaterialAccessComponent);
  fixture.componentRef.setInput('material', material);
  fixture.componentRef.setInput('now', () => NOW);
  if (extra.failed) fixture.componentRef.setInput('failed', true);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('MaterialAccessComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n()] }));

  it('shows title, type and a new-tab link for a published material', () => {
    const { root } = setup(PUBLISHED);
    const link = root.querySelector('a');

    expect(root.textContent).toContain('Guía de la unidad');
    expect(root.textContent).toContain('Archivo');
    expect(link?.textContent?.trim()).toBe('Abrir material');
    expect(link?.getAttribute('href')).toBe(PUBLISHED.accessUrl);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('aria-label')).toContain('Abrir material: Guía de la unidad');
  });

  it('names the link without a dangling colon when the material has no title', () => {
    const { root } = setup({ ...PUBLISHED, title: undefined });

    expect(root.querySelector('a')?.getAttribute('aria-label')).toBe(
      'Abrir material (se abre en una pestaña nueva)',
    );
  });

  it('shows an unknown type as Courses sent it', () => {
    const { root } = setup({ ...PUBLISHED, type: 'PODCAST' });

    expect(root.textContent).toContain('PODCAST');
  });

  it('says so in text for a draft and offers no link', () => {
    const { root } = setup({ contentId: 'c-1', status: 'draft', title: 'Apunte', type: 'LINK' });

    expect(root.textContent).toContain('En borrador, aún no disponible');
    expect(root.querySelector('a')).toBeNull();
  });

  it('says so in text when the material is not available', () => {
    const { root } = setup({ contentId: 'c-1', status: 'not-available' });

    expect(root.textContent).toContain('Material no disponible por ahora');
    expect(root.querySelector('a')).toBeNull();
  });

  it('treats a locked status like not available', () => {
    const { root } = setup({ contentId: 'c-1', status: 'locked' });

    expect(root.textContent).toContain('Material no disponible por ahora');
  });

  it('shows nothing without material', () => {
    const { root } = setup(undefined);

    expect(root.textContent?.trim()).toBe('');
  });

  it('links a published material signed over plain http (the platform storage)', () => {
    const accessUrl = 'http://tpi-plataforma.tail767776.ts.net:3900/course/a.pdf?X-Amz-Signature=1';
    const { root } = setup({ ...PUBLISHED, accessUrl });

    expect(root.querySelector('a')?.getAttribute('href')).toBe(accessUrl);
    expect(root.textContent).not.toContain('Material no disponible por ahora');
  });

  it.each(['ftp://files.example/a', 'javascript:alert(1)', undefined])(
    'never links a published material whose URL is %s',
    accessUrl => {
      const { root } = setup({ ...PUBLISHED, accessUrl });

      expect(root.querySelector('a')).toBeNull();
      expect(root.textContent).toContain('Material no disponible por ahora');
    },
  );

  it('emits opened and lets the browser follow the link while the URL is valid', () => {
    const { fixture, root } = setup(PUBLISHED);
    let opened = 0;
    let renewals = 0;
    fixture.componentInstance.opened.subscribe(() => opened++);
    fixture.componentInstance.renewalRequested.subscribe(() => renewals++);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });

    root.querySelector('a')?.dispatchEvent(event);

    expect(opened).toBe(1);
    expect(renewals).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  });

  it('cancels the click and asks for a fresh URL when it is expired or about to be', () => {
    const { fixture, root } = setup({
      ...PUBLISHED,
      accessUrlExpiresAt: new Date(NOW + 10_000).toISOString(),
    });
    let opened = 0;
    let renewals = 0;
    fixture.componentInstance.opened.subscribe(() => opened++);
    fixture.componentInstance.renewalRequested.subscribe(() => renewals++);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });

    root.querySelector('a')?.dispatchEvent(event);

    expect(opened).toBe(0);
    expect(renewals).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('shows the failure message as an alert', () => {
    const { root } = setup(PUBLISHED, { failed: true });

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos abrir el material, intentá de nuevo',
    );
  });
});
