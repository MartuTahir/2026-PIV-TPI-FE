import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportFormat, ExportToolsComponent } from './export-tools.component';

describe('ExportToolsComponent', () => {
  let fixture: ComponentFixture<ExportToolsComponent>;
  let requests: ExportFormat[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExportToolsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ExportToolsComponent);
    requests = [];
    fixture.componentInstance.exportRequested.subscribe(format => requests.push(format));
  });

  function buttons(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));
  }

  it('should ask for the parameters export in JSON and CSV', () => {
    // GIVEN a catalog with rows
    fixture.componentRef.setInput('parametersCount', 18);
    fixture.detectChanges();

    // WHEN the admin presses both buttons
    buttons()[0].click();
    buttons()[1].click();

    // THEN
    expect(requests).toEqual(['json', 'csv']);
  });

  it('should offer only the parameters catalog, since the audit export lives in the audit screen', () => {
    // GIVEN a catalog with rows
    fixture.componentRef.setInput('parametersCount', 18);

    // WHEN the component renders
    fixture.detectChanges();

    // THEN
    expect(buttons().length).toBe(2);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Auditoría');
  });

  it('should ask for nothing when it has nothing to export', () => {
    // GIVEN a catalog without rows
    fixture.detectChanges();

    // WHEN the admin presses every button and the component is asked directly
    buttons().forEach(button => button.click());
    fixture.componentInstance.requestExport('json');
    fixture.componentInstance.requestExport('csv');

    // THEN
    expect(requests).toEqual([]);
  });

  it('should ask for nothing while the host page is loading', () => {
    // GIVEN a catalog with rows, but the host page is still loading
    fixture.componentRef.setInput('parametersCount', 18);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.requestExport('json');

    // THEN
    expect(requests).toEqual([]);
  });
});
