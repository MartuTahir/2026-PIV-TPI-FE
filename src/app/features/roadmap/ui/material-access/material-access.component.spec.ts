import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { NodeMaterial } from '../../data-access/roadmap/roadmap.models';
import type { MaterialDisposition } from '../../domain/material-access';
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
  extra: { failed?: boolean; probe?: (url: string) => Promise<MaterialDisposition> } = {},
): { fixture: ComponentFixture<MaterialAccessComponent>; root: HTMLElement } {
  const fixture = TestBed.createComponent(MaterialAccessComponent);
  fixture.componentRef.setInput('material', material);
  fixture.componentRef.setInput('now', () => NOW);
  // Never reaches the network: the storage answer is whatever the test says (attachment by default).
  const attachment = (): Promise<MaterialDisposition> => Promise.resolve('attachment');
  fixture.componentRef.setInput('probe', extra.probe ?? attachment);
  if (extra.failed) fixture.componentRef.setInput('failed', true);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

/** Lets the storage probe resolve and renders its outcome. */
async function settle(fixture: ComponentFixture<MaterialAccessComponent>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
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

  describe('own-origin files adapt to how Courses signs them (T-33.4)', () => {
    const onAppOrigin = (file: string): NodeMaterial => ({
      ...PUBLISHED,
      accessUrl: `${location.origin}/_s3/course/${file}?X-Amz-Signature=abc`,
    });
    const inline = (): Promise<MaterialDisposition> => Promise.resolve('inline');

    const viewButton = (root: HTMLElement): HTMLElement | null =>
      Array.from(root.querySelectorAll<HTMLElement>('generic-button')).find(b =>
        b.textContent?.includes('Ver material'),
      ) ?? null;

    const clickView = (root: HTMLElement): void => {
      const inner = viewButton(root)?.querySelector('button') ?? viewButton(root);
      inner?.click();
    };

    it('downloads the file at once while Courses signs it as attachment (today)', async () => {
      const material = onAppOrigin('guia.pdf');
      const { fixture, root } = setup(material);
      await settle(fixture);
      const link = root.querySelector('a');

      expect(viewButton(root)).toBeNull();
      expect(link?.textContent?.trim()).toBe('Descargar material');
      expect(link?.getAttribute('href')).toBe(material.accessUrl);
      expect(link?.hasAttribute('download')).toBe(true);
      expect(link?.hasAttribute('target')).toBe(false);
      expect(link?.getAttribute('aria-label')).toBe('Descargar material: Guía de la unidad');
    });

    it('downloads when the storage could not tell how it serves the file', async () => {
      const { fixture, root } = setup(onAppOrigin('guia.pdf'), {
        probe: () => Promise.resolve('unknown'),
      });
      await settle(fixture);

      expect(root.querySelector('a')?.textContent?.trim()).toBe('Descargar material');
    });

    it('downloads a file the browser cannot show without asking the storage', async () => {
      const probe = vi.fn(inline);
      const { fixture, root } = setup(onAppOrigin('apunte.docx'), { probe });
      await settle(fixture);

      expect(probe).not.toHaveBeenCalled();
      expect(root.querySelector('a')?.textContent?.trim()).toBe('Descargar material');
    });

    it('shows an HTML page sanitized in a sandbox, never as a file or in a new tab', async () => {
      const probe = vi.fn(inline);
      const { fixture, root } = setup(onAppOrigin('pagina.html'), { probe });
      const loadHtml = vi.fn(() =>
        Promise.resolve('<h1 style="color: blue">Hola</h1><script>alert(1)</script>'),
      );
      fixture.componentRef.setInput('loadHtml', loadHtml);
      await settle(fixture);

      expect(probe).not.toHaveBeenCalled();
      expect(root.querySelector('a')).toBeNull();
      clickView(root);
      await settle(fixture);

      const frame = document.querySelector('app-html-page-frame iframe');
      expect(frame?.getAttribute('sandbox')).not.toContain('allow-scripts');
      expect(frame?.getAttribute('srcdoc')).toContain('<h1 style="color: blue">Hola</h1>');
      expect(frame?.getAttribute('srcdoc')).not.toContain('alert(1)');
      expect(document.querySelector('.viewer-fallback')).toBeNull();
    });

    it('offers the viewer and the new tab once Courses signs it inline, with no change here', async () => {
      const material = onAppOrigin('guia.pdf');
      const probe = vi.fn(inline);
      const { fixture, root } = setup(material, { probe });
      await settle(fixture);

      expect(probe).toHaveBeenCalledWith(material.accessUrl);
      expect(viewButton(root)).not.toBeNull();
      expect(root.querySelector('a')?.textContent?.trim()).toBe('Abrir en pestaña nueva');
    });

    it('shows a spinner, announced as a status, while the local copy of the PDF loads', async () => {
      const { fixture, root } = setup(onAppOrigin('guia.pdf'), { probe: inline });
      let release: (blob: Blob) => void = () => undefined;
      fixture.componentRef.setInput(
        'loadPdf',
        () => new Promise<Blob>(resolve => (release = resolve)),
      );
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-pdf');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      await settle(fixture);

      clickView(root);
      fixture.detectChanges();

      const status = root.querySelector('generic-drawer [aria-busy="true"]');
      expect(status?.querySelector('generic-spinner')).not.toBeNull();
      expect(status?.querySelector('[role="status"]')?.getAttribute('aria-label')).toBeTruthy();

      release(new Blob(['%PDF-1.7']));
      await settle(fixture);
      expect(root.querySelector('generic-drawer iframe')).not.toBeNull();
    });

    it('opens the PDF in a drawer from a local copy, never the storage URL, and emits opened', async () => {
      const material = onAppOrigin('guia.pdf');
      const { fixture, root } = setup(material, { probe: inline });
      const loadPdf = vi.fn(() => Promise.resolve(new Blob(['%PDF-1.7'])));
      fixture.componentRef.setInput('loadPdf', loadPdf);
      const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-pdf');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      await settle(fixture);
      let opened = 0;
      fixture.componentInstance.opened.subscribe(() => opened++);

      clickView(root);
      await settle(fixture);

      expect(loadPdf).toHaveBeenCalledWith(material.accessUrl, expect.any(AbortSignal));
      // The storage may answer the iframe with "attachment": the local copy is always a PDF.
      expect((createUrl.mock.calls[0][0] as Blob).type).toBe('application/pdf');
      const frame = root.querySelector('generic-drawer iframe');
      expect(frame?.getAttribute('src')).toBe('blob:local-pdf');
      expect(frame?.getAttribute('title')).toBe('Guía de la unidad');
      expect(root.querySelector('generic-drawer a')?.getAttribute('href')).toBe(material.accessUrl);
      expect(opened).toBe(1);
      vi.restoreAllMocks();
    });

    it('says the PDF could not be shown and keeps the new-tab link when reading it fails', async () => {
      const material = onAppOrigin('guia.pdf');
      const { fixture, root } = setup(material, { probe: inline });
      fixture.componentRef.setInput('loadPdf', () => Promise.reject(new Error('material 503')));
      await settle(fixture);

      clickView(root);
      await settle(fixture);

      expect(root.querySelector('generic-drawer iframe')).toBeNull();
      expect(root.querySelector('generic-drawer [role="alert"]')?.textContent).toContain(
        'No pudimos mostrar el PDF acá',
      );
      expect(root.querySelector('generic-drawer a')?.getAttribute('href')).toBe(material.accessUrl);
    });

    it('plays a video with controls and shows an image with its title as alt', async () => {
      const video = setup(onAppOrigin('clase.mp4'), { probe: inline });
      await settle(video.fixture);
      clickView(video.root);
      video.fixture.detectChanges();
      expect(video.root.querySelector('generic-drawer video')?.hasAttribute('controls')).toBe(true);

      const image = setup(onAppOrigin('diagrama.png'), { probe: inline });
      await settle(image.fixture);
      clickView(image.root);
      image.fixture.detectChanges();
      expect(image.root.querySelector('generic-drawer img')?.getAttribute('alt')).toBe(
        'Guía de la unidad',
      );
    });

    it('closes the viewer when a renewed URL comes back signed as attachment', async () => {
      const first = onAppOrigin('guia.pdf');
      const renewed = { ...first, accessUrl: `${first.accessUrl}&renewed=1` };
      const probe = (url: string): Promise<MaterialDisposition> =>
        Promise.resolve(url === renewed.accessUrl ? 'attachment' : 'inline');
      const { fixture, root } = setup(first, { probe });
      await settle(fixture);
      clickView(root);
      fixture.detectChanges();
      expect(root.querySelector('generic-drawer')).not.toBeNull();

      fixture.componentRef.setInput('material', renewed);
      await settle(fixture);

      expect(root.querySelector('generic-drawer')).toBeNull();
      expect(root.querySelector('a')?.textContent?.trim()).toBe('Descargar material');
    });

    it('asks for a fresh URL instead of opening the viewer when it is about to expire', async () => {
      const { fixture, root } = setup(
        { ...onAppOrigin('guia.pdf'), accessUrlExpiresAt: new Date(NOW + 10_000).toISOString() },
        { probe: inline },
      );
      await settle(fixture);
      let renewals = 0;
      fixture.componentInstance.renewalRequested.subscribe(() => renewals++);

      clickView(root);
      fixture.detectChanges();

      expect(renewals).toBe(1);
      expect(root.querySelector('generic-drawer')).toBeNull();
    });

    it('opens a URL of another origin in a new tab, without asking the storage', async () => {
      const probe = vi.fn(inline);
      const { fixture, root } = setup(PUBLISHED, { probe });
      await settle(fixture);

      expect(probe).not.toHaveBeenCalled();
      expect(viewButton(root)).toBeNull();
      expect(root.querySelector('a')?.textContent?.trim()).toBe('Abrir material');
    });
  });

  it('shows the failure message as an alert', () => {
    const { root } = setup(PUBLISHED, { failed: true });

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos abrir el material, intentá de nuevo',
    );
  });
});
