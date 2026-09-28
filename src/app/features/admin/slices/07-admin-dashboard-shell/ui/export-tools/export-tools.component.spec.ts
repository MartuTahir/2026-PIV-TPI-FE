import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportRequest, ExportToolsComponent } from './export-tools.component';

describe('ExportToolsComponent', () => {
  let fixture: ComponentFixture<ExportToolsComponent>;
  let requests: ExportRequest[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExportToolsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ExportToolsComponent);
    requests = [];
    fixture.componentInstance.exportRequested.subscribe(request => requests.push(request));
  });

  function buttons(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));
  }

  it('should ask for the parameters export in JSON and CSV', () => {
    fixture.componentRef.setInput('parametersCount', 18);
    fixture.detectChanges();

    buttons()[0].click();
    buttons()[1].click();

    expect(requests).toEqual([
      { dataset: 'parameters', format: 'json' },
      { dataset: 'parameters', format: 'csv' },
    ]);
  });

  it('should ask for the audit export when there are audit rows', () => {
    fixture.componentRef.setInput('auditLogsCount', 3);
    fixture.detectChanges();

    buttons()[2].click();
    buttons()[3].click();

    expect(requests).toEqual([
      { dataset: 'audit', format: 'json' },
      { dataset: 'audit', format: 'csv' },
    ]);
  });

  it('should ask for nothing when it has nothing to export', () => {
    fixture.detectChanges();

    buttons().forEach(button => button.click());
    fixture.componentInstance.requestExport('parameters', 'json');
    fixture.componentInstance.requestExport('audit', 'csv');

    expect(requests).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sin registros de auditoría para exportar todavía.',
    );
  });

  it('should ask for nothing while the host page is loading', () => {
    fixture.componentRef.setInput('parametersCount', 18);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    fixture.componentInstance.requestExport('parameters', 'json');

    expect(requests).toEqual([]);
  });
});
