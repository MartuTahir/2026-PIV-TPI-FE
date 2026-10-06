import {
  CONTENT_FILE_ACCEPT,
  CONTENT_URL_MAX_LENGTH,
  CourseContent,
  MAX_CONTENT_FILE_BYTES,
  contentIconName,
  contentTypeLabel,
  extensionOf,
  externalHost,
  formatFileSize,
  mimeTypeFor,
  validateContentFile,
  validateExternalUrl,
} from './course-content.models';

function fileOfSize(name: string, size: number): File {
  // A sparse File: only its size matters for the checks.
  return new File([new Uint8Array(size)], name);
}

function content(overrides: Partial<CourseContent>): CourseContent {
  return {
    id: 'k1',
    course_cohort_id: 'c1',
    course_section_id: null,
    type: 'FILE',
    title: 'Material',
    external_url: null,
    file_name: 'a.pdf',
    content_type: 'application/pdf',
    size: 10,
    status: 'READY',
    created_datetime: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('course-content.models', () => {
  describe('extensionOf', () => {
    it('returns the lower-case extension after the last dot', () => {
      expect(extensionOf('Informe.PDF')).toBe('pdf');
      expect(extensionOf('mi.tp.final.docx')).toBe('docx');
    });

    it('returns an empty string without a usable extension', () => {
      expect(extensionOf('informe')).toBe('');
      expect(extensionOf('informe.')).toBe('');
    });
  });

  describe('mimeTypeFor', () => {
    it('maps each accepted extension to the MIME type the backend expects', () => {
      expect(mimeTypeFor('a.pdf')).toBe('application/pdf');
      expect(mimeTypeFor('a.csv')).toBe('text/csv');
      expect(mimeTypeFor('a.txt')).toBe('text/plain');
      expect(mimeTypeFor('a.docx')).toContain('wordprocessingml');
      expect(mimeTypeFor('a.xlsx')).toContain('spreadsheetml');
      expect(mimeTypeFor('a.pptx')).toContain('presentationml');
      expect(mimeTypeFor('a.png')).toBe('image/png');
      expect(mimeTypeFor('a.webp')).toBe('image/webp');
    });

    it('accepts both JPEG extensions, in any case', () => {
      expect(mimeTypeFor('foto.jpg')).toBe('image/jpeg');
      expect(mimeTypeFor('FOTO.JPEG')).toBe('image/jpeg');
    });

    it('returns null for anything else', () => {
      expect(mimeTypeFor('virus.exe')).toBeNull();
      expect(mimeTypeFor('clase.mp4')).toBeNull();
      expect(mimeTypeFor('informe.pdf.exe')).toBeNull();
      expect(mimeTypeFor('sin-extension')).toBeNull();
    });
  });

  describe('CONTENT_FILE_ACCEPT', () => {
    it('lists every accepted extension for the file picker', () => {
      expect(CONTENT_FILE_ACCEPT).toBe('.pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp');
    });
  });

  describe('validateContentFile', () => {
    it('accepts a valid file', () => {
      expect(validateContentFile(fileOfSize('informe.pdf', 1000))).toBe('');
    });

    it('accepts a file of exactly 20 MB', () => {
      expect(validateContentFile(fileOfSize('justo.pdf', MAX_CONTENT_FILE_BYTES))).toBe('');
    });

    it('rejects a file one byte over 20 MB', () => {
      expect(validateContentFile(fileOfSize('grande.pdf', MAX_CONTENT_FILE_BYTES + 1))).toContain(
        '20 MB',
      );
    });

    it('rejects an empty file', () => {
      expect(validateContentFile(fileOfSize('vacio.pdf', 0))).toContain('vacío');
    });

    it('rejects a type that is not allowed', () => {
      expect(validateContentFile(fileOfSize('virus.exe', 10))).toContain('no permitido');
    });
  });

  describe('validateExternalUrl', () => {
    it('accepts http and https addresses', () => {
      expect(validateExternalUrl('https://example.com/guia')).toBe('');
      expect(validateExternalUrl('http://example.com')).toBe('');
      expect(validateExternalUrl('  https://youtu.be/abc123  ')).toBe('');
    });

    it('requires a value', () => {
      expect(validateExternalUrl('')).toContain('obligatoria');
      expect(validateExternalUrl('   ')).toContain('obligatoria');
    });

    it('rejects any other scheme', () => {
      expect(validateExternalUrl('javascript:alert(1)')).toContain('http');
      expect(validateExternalUrl('ftp://example.com/a')).toContain('http');
      expect(validateExternalUrl('data:text/html,hola')).toContain('http');
    });

    it('rejects an address that is not valid', () => {
      expect(validateExternalUrl('example.com/guia')).toContain('no es válida');
      expect(validateExternalUrl('https://')).toContain('no es válida');
    });

    it('rejects spaces and embedded credentials', () => {
      expect(validateExternalUrl('https://example.com/con espacio')).toContain('espacios');
      expect(validateExternalUrl('https://usuario:clave@example.com/')).toContain('usuario');
    });

    it('rejects an address over the maximum length', () => {
      const prefix = 'https://example.com/';
      const longest = prefix + 'a'.repeat(CONTENT_URL_MAX_LENGTH - prefix.length);

      expect(validateExternalUrl(longest)).toBe('');
      expect(validateExternalUrl(longest + 'a')).toContain(String(CONTENT_URL_MAX_LENGTH));
    });
  });

  describe('presentation helpers', () => {
    it('labels each content type', () => {
      expect(contentTypeLabel('FILE')).toBe('Archivo');
      expect(contentTypeLabel('LINK')).toBe('Enlace');
      expect(contentTypeLabel('VIDEO_EXTERNAL')).toBe('Video externo');
    });

    it('picks an icon by type, with a PDF icon for PDF files', () => {
      expect(contentIconName(content({ type: 'VIDEO_EXTERNAL' }))).toBe('video');
      expect(contentIconName(content({ type: 'LINK' }))).toBe('link');
      expect(contentIconName(content({ content_type: 'application/pdf' }))).toBe('pdf');
      expect(contentIconName(content({ content_type: 'text/csv' }))).toBe('folder');
    });

    it('formats sizes in bytes, kilobytes and megabytes', () => {
      expect(formatFileSize(850)).toBe('850 B');
      expect(formatFileSize(12 * 1024 + 512)).toBe('12,5 KB');
      expect(formatFileSize(3.2 * 1024 * 1024)).toBe('3,2 MB');
    });

    it('shows the host of an address, or the raw value when it cannot be parsed', () => {
      expect(externalHost('https://youtu.be/abc123')).toBe('youtu.be');
      expect(externalHost('no-es-una-url')).toBe('no-es-una-url');
    });
  });
});
