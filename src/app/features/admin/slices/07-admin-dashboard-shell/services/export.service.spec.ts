import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { ExportService } from './export.service';

describe('ExportService', () => {
  let service: ExportService;

  beforeEach(() => {
    service = TestBed.inject(ExportService);
  });

  it('should not touch the DOM outside the browser', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const serverService = TestBed.inject(ExportService);
    const createObjectURLMock = vi.fn();
    globalThis.URL.createObjectURL = createObjectURLMock;

    serverService.exportToJson({ test: 123 }, 'parametros-catalogo');

    expect(createObjectURLMock).not.toHaveBeenCalled();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('convertToCsv', () => {
    it('should return empty string when data is empty and no columns provided', () => {
      const result = service.convertToCsv([]);
      expect(result).toBe('');
    });

    it('should return header row when data is empty but columns are provided', () => {
      const columns = [
        { key: 'paramKey', header: 'Clave' },
        { key: 'value', header: 'Valor' },
      ];
      const result = service.convertToCsv([], columns);
      expect(result).toBe('"Clave","Valor"');
    });

    it('should convert an array of objects to CSV with inferred headers', () => {
      const data = [
        { key: 'PAR-01', name: 'XP base', version: 1 },
        { key: 'PAR-13', name: 'Reintentos', version: 3 },
      ];

      const result = service.convertToCsv(data);
      const expected =
        '"key","name","version"\r\n' + '"PAR-01","XP base","1"\r\n' + '"PAR-13","Reintentos","3"';

      expect(result).toBe(expected);
    });

    it('should properly escape quotes and commas in CSV values', () => {
      const data = [{ key: 'PAR-01', description: 'XP base, con "dificultad" media' }];

      const result = service.convertToCsv(data);
      expect(result).toContain('"XP base, con ""dificultad"" media"');
    });

    it('should handle complex object/JSON values by stringifying them', () => {
      const data = [{ key: 'PAR-01', value: { easy: 100, hard: 500 } }];

      const result = service.convertToCsv(data);
      expect(result).toContain('"{""easy"":100,""hard"":500}"');
    });
  });

  describe('exportToJson & exportToCsv download triggers', () => {
    it('should trigger download when exporting JSON', () => {
      const createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/mock-uuid');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);

      service.exportToJson({ test: 123 }, 'parametros-catalogo');

      expect(createObjectURLMock).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      clickSpy.mockRestore();
    });

    it('should trigger download when exporting CSV', () => {
      const createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/mock-uuid');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);

      service.exportToCsv([{ key: 'PAR-01', val: 100 }], 'parametros-catalogo');

      expect(createObjectURLMock).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      clickSpy.mockRestore();
    });
  });
});
