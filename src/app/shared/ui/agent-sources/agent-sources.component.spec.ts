import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { AgentCitation } from '../../agent/agent.models';
import { AgentSourcesComponent } from './agent-sources.component';

describe('AgentSourcesComponent', () => {
  let fixture: ComponentFixture<AgentSourcesComponent>;

  function render(citations: readonly AgentCitation[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AgentSourcesComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AgentSourcesComponent);
    fixture.componentRef.setInput('citations', citations);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists every source with its page and names each document once in the summary', () => {
    const host = render([
      { documentName: 'apunte.pdf', pageNumber: 3, excerpt: 'Una pila es LIFO.' },
      { documentName: 'apunte.pdf', pageNumber: 5, excerpt: 'Push y pop.' },
      { documentName: 'guia.pdf', excerpt: 'Ejercicio 2.' },
    ]);

    expect(fixture.componentInstance.documents()).toEqual(['apunte.pdf', 'guia.pdf']);
    const sources = host.querySelectorAll('.source');
    expect(sources.length).toBe(3);
    expect(sources[0].textContent).toContain('pág. 3');
    expect(sources[2].querySelector('.source-page')).toBeNull();
    expect(sources[2].textContent).toContain('Ejercicio 2.');
  });

  it('draws nothing when the answer has no sources', () => {
    const host = render([]);

    expect(host.querySelector('generic-disclosure')).toBeNull();
  });
});
