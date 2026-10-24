import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import type { ContentPreview } from '../../data-access/content-preview';
import { ContentPreviewComponent } from './content-preview.component';

describe('ContentPreviewComponent', () => {
  let fixture: ComponentFixture<ContentPreviewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ContentPreviewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ContentPreviewComponent);
    fixture.componentRef.setInput('title', 'Guía');
  });

  function render(preview: ContentPreview): HTMLElement {
    fixture.componentRef.setInput('preview', preview);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows a PDF from its local copy in a titled frame', () => {
    const frame = render({ kind: 'pdf', objectUrl: 'blob:local-pdf' }).querySelector('iframe');

    expect(frame?.getAttribute('src')).toBe('blob:local-pdf');
    expect(frame?.getAttribute('title')).toBe('Guía');
  });

  it('never frames a PDF address that is not a local copy', () => {
    expect(
      render({ kind: 'pdf', objectUrl: 'https://elsewhere.test/x.pdf' }).querySelector('iframe'),
    ).toBeNull();
  });

  it('shows an image with the content title as its text alternative', () => {
    const image = render({ kind: 'image', url: 'https://s/foto.png' }).querySelector('img');

    expect(image?.getAttribute('src')).toBe('https://s/foto.png');
    expect(image?.getAttribute('alt')).toBe('Guía');
  });

  it('shows plain text and warns when it was cut', () => {
    const host = render({ kind: 'text', text: 'hola mundo', truncated: true });

    expect(host.querySelector('generic-code-block')?.textContent).toContain('hola mundo');
    expect(host.textContent).toContain('Vista previa parcial');
  });

  it('shows a CSV as a table, naming the columns without a header', () => {
    const host = render({
      kind: 'table',
      header: ['nombre', ''],
      rows: [
        ['Ana', '9'],
        ['Juan', '7', 'extra'],
      ],
      truncated: false,
    });

    expect(host.querySelector('generic-table')).not.toBeNull();
    expect(host.textContent).toContain('nombre');
    expect(host.textContent).toContain('Columna 2');
    expect(host.textContent).toContain('Columna 3');
    expect(host.textContent).toContain('Ana');
    expect(host.textContent).not.toContain('Vista previa parcial');
  });

  it('plays a YouTube video in its no-cookie player', () => {
    const frame = render({
      kind: 'video',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    }).querySelector('iframe');

    expect(frame?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(frame?.getAttribute('title')).toBe('Guía');
    expect(frame?.hasAttribute('allowfullscreen')).toBe(true);
  });

  it('never frames a video address that is not a known player', () => {
    expect(
      render({ kind: 'video', embedUrl: 'https://elsewhere.test/embed/x' }).querySelector('iframe'),
    ).toBeNull();
  });

  it('explains that Office files have no preview', () => {
    expect(render({ kind: 'none' }).textContent).toContain('Este archivo no tiene vista previa');
  });

  it('shows rendered markdown and warns when it was cut', () => {
    const host = render({
      kind: 'markdown',
      text: '# Hola mundo\nUn párrafo con **negrita**',
      truncated: true,
    });

    expect(host.querySelector('.viewer-markdown')).not.toBeNull();
    expect(host.textContent).toContain('Hola mundo');
    expect(host.textContent).toContain('Un párrafo con negrita');
    expect(host.querySelector('strong')?.textContent).toBe('negrita');
    expect(host.textContent).toContain('Vista previa parcial');
  });

  it('renders markdown without executing or creating executable script tags', () => {
    const host = render({
      kind: 'markdown',
      text: '# Guía con script\n<script>window.xssExecuted = true;</script>\nTexto seguro',
      truncated: false,
    });

    expect(host.querySelector('.viewer-markdown')).not.toBeNull();
    expect(host.querySelector('script')).toBeNull();
    expect(host.textContent).toContain('Guía con script');
    expect(host.textContent).toContain('Texto seguro');
  });
});
