import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { tooltipOf } from '../../../testing/tooltip.testing';
import { AgentCitation } from '../../agent/agent.models';
import { AgentSourcesComponent } from './agent-sources.component';

describe('AgentSourcesComponent', () => {
  let fixture: ComponentFixture<AgentSourcesComponent>;
  let component: AgentSourcesComponent;

  function render(citations: readonly AgentCitation[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AgentSourcesComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AgentSourcesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('citations', citations);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const sampleCitations: readonly AgentCitation[] = [
    { documentName: 'apunte.pdf', pageNumber: 3, excerpt: 'Una pila es LIFO.' },
    { documentName: 'apunte.pdf', pageNumber: 5, excerpt: 'Push y pop.' },
    { documentName: 'TUP_4C_PIV_BE_TEO_U3_Docker.pdf', excerpt: 'Docker Daemon.' },
  ];

  it('draws nothing when the answer has no sources', () => {
    const host = render([]);

    expect(host.querySelector('.agent-sources')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
  });

  it('renders a collapsed toggle button with chevron, aria-label and tooltip by default', () => {
    const host = render(sampleCitations);

    const button = host.querySelector<HTMLButtonElement>('.agent-sources-toggle');
    expect(button).not.toBeNull();
    expect(button?.getAttribute('aria-label')).toBe('Ver fragmentos de las fuentes');
    expect(button?.getAttribute('aria-expanded')).toBe('false');

    const tooltip = host.querySelector('generic-tooltip');
    expect(tooltip).not.toBeNull();

    button?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(tooltipOf(button)?.textContent?.trim()).toBe('Ver fuentes');

    // The sources list is not shown while collapsed
    expect(host.querySelector('.sources')).toBeNull();
  });

  it('reveals the sources on hover (mouseenter) and hides them on mouseleave', () => {
    const host = render(sampleCitations);
    const container = host.querySelector<HTMLElement>('.agent-sources')!;

    // Hover
    container.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();

    expect(component.isOpen()).toBe(true);
    const sources = host.querySelectorAll('.source');
    expect(sources.length).toBe(3);
    expect(sources[0].textContent).toContain('apunte.pdf');
    expect(sources[0].textContent).toContain('pág. 3');
    expect(sources[0].textContent).toContain('Una pila es LIFO.');
    expect(sources[2].textContent).toContain('TUP_4C_PIV_BE_TEO_U3_Docker.pdf');
    expect(sources[2].textContent).toContain('Docker Daemon.');

    const chevron = host.querySelector('.agent-sources-chevron');
    expect(chevron?.classList).toContain('is-open');

    // Mouse leave
    container.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();

    expect(component.isOpen()).toBe(false);
    expect(host.querySelector('.sources')).toBeNull();
  });

  it('pins the sources open on click so they stay open after mouseleave, and closes on next click', () => {
    const host = render(sampleCitations);
    const button = host.querySelector<HTMLButtonElement>('.agent-sources-toggle')!;
    const container = host.querySelector<HTMLElement>('.agent-sources')!;

    // Click pins open
    button.click();
    fixture.detectChanges();

    expect(component.isOpen()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('.sources')).not.toBeNull();

    // Mouse leave does NOT close while pinned
    container.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();

    expect(component.isOpen()).toBe(true);
    expect(host.querySelector('.sources')).not.toBeNull();

    // Second click unpins and closes
    button.click();
    fixture.detectChanges();

    expect(component.isOpen()).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.sources')).toBeNull();
  });

  it('closes pinned sources when Escape key is pressed', () => {
    const host = render(sampleCitations);
    const button = host.querySelector<HTMLButtonElement>('.agent-sources-toggle')!;

    button.click();
    fixture.detectChanges();
    expect(component.isOpen()).toBe(true);

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(component.isOpen()).toBe(false);
    expect(host.querySelector('.sources')).toBeNull();
  });
});
