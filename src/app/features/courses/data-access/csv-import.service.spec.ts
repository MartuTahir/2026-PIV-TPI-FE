import { firstValueFrom, lastValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CSV_IMPORT_ENDPOINT, CSV_TEMPLATE_ENDPOINT } from './csv-import.models';
import { CsvImportService } from './csv-import.service';

function jsonResponse(body: unknown, status = 200, statusText = 'OK'): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: () => Promise.resolve(body),
    blob: () => Promise.resolve(new Blob([])),
  } as Response;
}

function brokenBodyResponse(status: number, statusText: string): Response {
  return {
    ok: false,
    status,
    statusText,
    json: () => Promise.reject(new Error('non-json body')),
    blob: () => Promise.resolve(new Blob([])),
  } as Response;
}

function noContentResponse(): Response {
  return {
    ok: true,
    status: 204,
    statusText: 'No Content',
    json: () => Promise.reject(new Error('must not be called')),
    blob: () => Promise.resolve(new Blob([])),
  } as Response;
}

describe('CsvImportService', () => {
  let service: CsvImportService;

  beforeEach(() => {
    service = new CsvImportService();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('downloadTemplate', () => {
    it('downloads the roster template as a Blob through the api base URL', async () => {
      const blob = new Blob(['nombre,email\n'], { type: 'text/csv' });
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        blob: () => Promise.resolve(blob),
      });
      vi.stubGlobal('fetch', fetchMock);

      const result: Blob = await lastValueFrom(service.downloadTemplate());

      expect(result).toBe(blob);
      expect(fetchMock).toHaveBeenCalledWith('/api' + CSV_TEMPLATE_ENDPOINT, {
        credentials: 'same-origin',
      });
    });

    it('surfaces a backend error with its message', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(jsonResponse({ message: 'Template not found' }, 404, 'Not Found'));
      vi.stubGlobal('fetch', fetchMock);

      await expect(lastValueFrom(service.downloadTemplate())).rejects.toThrow('Template not found');
    });

    it('falls back to the HTTP status when the error body is not JSON', async () => {
      const fetchMock = vi.fn().mockResolvedValue(brokenBodyResponse(502, 'Bad Gateway'));
      vi.stubGlobal('fetch', fetchMock);

      await expect(lastValueFrom(service.downloadTemplate())).rejects.toThrow('502 Bad Gateway');
    });
  });

  describe('importRoster', () => {
    it('posts the selected file as multipart form data', async () => {
      const file = new File(['nombre,email\npedro,x\n'], 'padron.csv', { type: 'text/csv' });
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ imported_count: 1 }));
      vi.stubGlobal('fetch', fetchMock);

      await lastValueFrom(service.importRoster(file));

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api' + CSV_IMPORT_ENDPOINT);
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('same-origin');
      const sent = init.body as FormData;
      expect(sent).toBeInstanceOf(FormData);
      const appended = sent.get('file') as File;
      expect(appended).toBeInstanceOf(File);
      expect(appended.name).toBe('padron.csv');
    });

    it('normalizes the snake_case response to the camelCase model', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse({
          processed_count: 10,
          added_count: 7,
          duplicates_count: 2,
          rejected_count: 1,
          errors: [{ row: 3, message: 'email duplicado' }],
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await firstValueFrom(
        service.importRoster(new File(['a\n'], 'padron.csv', { type: 'text/csv' })),
      );

      expect(result.processedCount).toBe(10);
      expect(result.addedCount).toBe(7);
      expect(result.duplicatesCount).toBe(2);
      expect(result.rejectedCount).toBe(1);
      expect(result.errors).toEqual([{ row: 3, message: 'email duplicado' }]);
    });

    it('passes camelCase contract keys through untouched', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse({
          processedCount: 4,
          addedCount: 3,
          duplicatesCount: 1,
          rejectedCount: 0,
          errors: [],
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await firstValueFrom(
        service.importRoster(new File(['a\n'], 'padron.csv', { type: 'text/csv' })),
      );

      expect(result.processedCount).toBe(4);
      expect(result.addedCount).toBe(3);
      expect(result.duplicatesCount).toBe(1);
      expect(result.rejectedCount).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it('treats an empty 204 response as a successful import', async () => {
      const fetchMock = vi.fn().mockResolvedValue(noContentResponse());
      vi.stubGlobal('fetch', fetchMock);

      const result = await firstValueFrom(
        service.importRoster(new File(['nombre,email\n'], 'padron.csv', { type: 'text/csv' })),
      );

      expect(result.processedCount).toBe(0);
      expect(result.addedCount).toBe(0);
      expect(result.duplicatesCount).toBe(0);
      expect(result.rejectedCount).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it('surfaces a backend error with its message', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(jsonResponse({ message: 'CSV inválido' }, 422, 'Unprocessable Entity'));
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        firstValueFrom(service.importRoster(new File(['x\n'], 'padron.csv'))),
      ).rejects.toThrow('CSV inválido');
    });
  });
});
