import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GeneratorSectionComponent } from './generator-section.component';

describe('GeneratorSectionComponent', () => {
  let fixture: ComponentFixture<GeneratorSectionComponent>;

  function render(inputs: { collapsible?: boolean; forceOpen?: boolean } = {}): void {
    fixture.componentRef.setInput('number', 1);
    fixture.componentRef.setInput('heading', 'Material');
    fixture.componentRef.setInput('badge', '1 material');
    fixture.componentRef.setInput('collapsible', inputs.collapsible ?? false);
    fixture.componentRef.setInput('forceOpen', inputs.forceOpen ?? false);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function toggle(): HTMLButtonElement | null {
    return host().querySelector<HTMLButtonElement>('generic-disclosure button.toggle');
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GeneratorSectionComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(GeneratorSectionComponent);
  });

  it('is a plain section by default: no disclosure', () => {
    render();

    expect(host().querySelector('generic-disclosure')).toBeNull();
    expect(host().querySelector('h2')?.textContent).toContain('Material');
    expect(host().textContent).toContain('1 material');
  });

  it('folds and unfolds from its header, keeping the body in the page', () => {
    render({ collapsible: true });
    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');
    expect(host().textContent).toContain('1 material');

    toggle()!.click();
    fixture.detectChanges();

    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
    // Folded, not removed: what was typed in it stays.
    expect(host().querySelector('.body')).not.toBeNull();

    toggle()!.click();
    fixture.detectChanges();

    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');
  });

  it('stays open while it has an error to show, whatever the header says', () => {
    render({ collapsible: true });
    toggle()!.click();
    fixture.detectChanges();
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');

    fixture.componentRef.setInput('forceOpen', true);
    fixture.detectChanges();

    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');
  });
});
