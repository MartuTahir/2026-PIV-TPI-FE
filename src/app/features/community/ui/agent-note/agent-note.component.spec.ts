import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AgentNote } from '../../data-access/community.models';
import { AgentNoteComponent } from './agent-note.component';

describe('AgentNoteComponent', () => {
  let fixture: ComponentFixture<AgentNoteComponent>;

  const note = (extra: Partial<AgentNote>): AgentNote => ({
    id: 'n-1',
    triggerType: 'POST',
    triggerId: 'p-1',
    status: 'READY',
    createdAt: '2026-10-22T12:00:00Z',
    ...extra,
  });

  function render(value: AgentNote): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AgentNoteComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AgentNoteComponent);
    fixture.componentRef.setInput('note', value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the answer of the agent with its sources, named as a note', () => {
    const host = render(
      note({
        contentMarkdown: 'Una pila es LIFO.',
        citations: [{ documentName: 'apunte.pdf', pageNumber: 3, excerpt: 'LIFO' }],
      }),
    );

    expect(host.querySelector('aside')?.getAttribute('aria-label')).toBe('Nota del agente');
    expect(host.querySelector('.agent-note-text')?.textContent).toBe('Una pila es LIFO.');
    const toggle = host.querySelector<HTMLButtonElement>('.agent-sources-toggle');
    expect(toggle).not.toBeNull();
    toggle?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-agent-sources')?.textContent).toContain('apunte.pdf');
  });

  it('says it is writing while the note is pending, without a live region of its own', () => {
    const host = render(note({ status: 'PENDING' }));

    expect(host.querySelector('.agent-note-status')?.textContent).toContain(
      'El agente está preparando su nota…',
    );
    expect(host.querySelector('generic-spinner')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('p[role="status"]')).toBeNull();
    expect(host.querySelector('.agent-note-text')).toBeNull();
  });

  it('shows a status it does not know as a failure, never as a raw key', () => {
    const host = render(note({ status: 'TIMEOUT' as AgentNote['status'] }));

    expect(host.textContent).toContain('El agente no está disponible ahora. Probá más tarde.');
    expect(host.textContent).not.toContain('community.agentNote');
  });

  it('says the material does not cover it when the note came back empty', () => {
    const host = render(note({ contentMarkdown: '  ' }));

    expect(host.textContent).toContain('El agente no encontró esto en el material del curso.');
  });

  it('explains why it did not answer', () => {
    const host = render(note({ status: 'LIMITED' }));

    expect(host.textContent).toContain('Se alcanzó el límite del agente. Probá más tarde.');
    expect(host.querySelector('app-agent-sources')).toBeNull();
  });

  it('shows the answer without its inline source reference when the note has sources', () => {
    const host = render(
      note({
        contentMarkdown: 'Una pila es LIFO (ver apunte.pdf).',
        citations: [{ documentName: 'apunte.pdf', pageNumber: 3, excerpt: 'LIFO' }],
      }),
    );

    expect(host.querySelector('.agent-note-text')?.textContent).toBe('Una pila es LIFO.');
  });

  it('shows the status line when nothing is left of the text after the sources are removed', () => {
    const host = render(
      note({
        contentMarkdown: '(ver apunte.pdf)',
        citations: [{ documentName: 'apunte.pdf', excerpt: 'LIFO' }],
      }),
    );

    expect(host.querySelector('.agent-note-text')).toBeNull();
  });
});
