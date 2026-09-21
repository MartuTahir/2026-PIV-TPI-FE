import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResolutionSpacePlaceholderComponent } from './resolution-space-placeholder.component';

describe('ResolutionSpacePlaceholderComponent', () => {
  let fixture: ComponentFixture<ResolutionSpacePlaceholderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ResolutionSpacePlaceholderComponent] });
    fixture = TestBed.createComponent(ResolutionSpacePlaceholderComponent);
  });

  it('renders the statement and the saved draft read-only', () => {
    fixture.componentRef.setInput('statement', 'Consigna del desafío');
    fixture.componentRef.setInput('draftCode', 'class Main {}');
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent;
    expect(content).toContain('Consigna del desafío');
    expect(content).toContain('class Main {}');
    expect(fixture.nativeElement.querySelector('pre')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });

  it('informs when there is no saved draft', () => {
    fixture.componentRef.setInput('statement', 'Consigna');
    fixture.componentRef.setInput('draftCode', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Todavía no hay un borrador guardado');
  });
});
