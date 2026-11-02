import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NodeInspectorComponent } from './node-inspector.component';

describe('NodeInspectorComponent', () => {
  it('shows saved node details and connections without editing controls', async () => {
    await TestBed.configureTestingModule({
      imports: [NodeInspectorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NodeInspectorComponent);
    fixture.componentRef.setInput('name', 'Entrega');
    fixture.componentRef.setInput('typeLabel', 'Desafío práctico');
    fixture.componentRef.setInput('unitName', 'Unidad 1');
    fixture.componentRef.setInput('activity', {
      id: 'a',
      name: 'Entrega',
      type: 'practical-challenge',
      isMandatory: true,
      positionX: 0,
      positionY: 0,
      allowedRetries: 2,
    });
    fixture.componentRef.setInput('prerequisites', [
      { ownerId: 'a', ownerKind: 'node', leafId: 'b', leafKind: 'node', name: 'Introducción' },
    ]);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Entrega');
    expect(element.textContent).toContain('Introducción');
    expect(element.querySelector('input, select')).toBeNull();
    expect(element.querySelector('button[genericIconButton]')).not.toBeNull();
  });
});
