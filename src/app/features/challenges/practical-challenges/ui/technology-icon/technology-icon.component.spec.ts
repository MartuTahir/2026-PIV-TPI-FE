import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TechnologyIconComponent } from './technology-icon.component';

function renderImg(id: string): HTMLImageElement {
  const fixture = TestBed.createComponent(TechnologyIconComponent);
  fixture.componentRef.setInput('technologyId', id);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('img')!;
}

describe('TechnologyIconComponent', () => {
  it('shows the decorative SVG of a known technology', () => {
    const img = renderImg('java');
    expect(img.getAttribute('src')).toBe('assets/icons/tech/java.svg');
    expect(img.getAttribute('aria-hidden')).toBe('true');
    expect(img.getAttribute('alt')).toBe('');
  });

  it('reuses the SQL icon for H2', () => {
    expect(renderImg('h2').getAttribute('src')).toBe('assets/icons/tech/sql-query.svg');
  });

  it('falls back to the generic code icon for an unknown id', () => {
    expect(renderImg('rust').getAttribute('src')).toBe('assets/icons/tech/generic.svg');
  });
});
