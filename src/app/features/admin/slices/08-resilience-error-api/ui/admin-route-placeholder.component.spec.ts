import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdminRoutePlaceholderComponent } from './admin-route-placeholder.component';

describe('AdminRoutePlaceholderComponent', () => {
  let fixture: ComponentFixture<AdminRoutePlaceholderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminRoutePlaceholderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminRoutePlaceholderComponent);
  });

  it('renders the section title provided as input', () => {
    fixture.componentRef.setInput('sectionTitle', 'Auditoría');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Auditoría');
    expect(text).toContain('construcción');
  });

  it('falls back to a default construction title when no section title is bound', () => {
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sección en construcción');
  });
});
