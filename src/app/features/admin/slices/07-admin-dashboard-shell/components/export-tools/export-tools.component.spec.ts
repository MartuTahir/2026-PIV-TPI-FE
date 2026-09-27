// @vitest-environment jsdom
import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportToolsComponent } from './export-tools.component';
import { ExportService } from '../../services/export.service';

describe('ExportToolsComponent', () => {
  let component: ExportToolsComponent;
  let mockExportService: {
    exportToJson: ReturnType<typeof vi.fn>;
    exportToCsv: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockExportService = {
      exportToJson: vi.fn(),
      exportToCsv: vi.fn(),
    };

    const injector = Injector.create({
      providers: [{ provide: ExportService, useValue: mockExportService }],
    });

    component = runInInjectionContext(injector, () => new ExportToolsComponent());
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should call exportService.exportToJson when exportParametersJson is invoked', () => {
    component.exportParametersJson();
    expect(mockExportService.exportToJson).toHaveBeenCalled();
  });

  it('should call exportService.exportToCsv when exportParametersCsv is invoked', () => {
    component.exportParametersCsv();
    expect(mockExportService.exportToCsv).toHaveBeenCalled();
  });

  it('should call exportService.exportToJson when exportAuditJson is invoked', () => {
    component.exportAuditJson();
    expect(mockExportService.exportToJson).toHaveBeenCalled();
  });

  it('should call exportService.exportToCsv when exportAuditCsv is invoked', () => {
    component.exportAuditCsv();
    expect(mockExportService.exportToCsv).toHaveBeenCalled();
  });
});
