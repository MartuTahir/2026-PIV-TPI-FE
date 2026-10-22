import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  PostModerationModalComponent,
  type PostModerationDialogAction,
} from './post-moderation-modal.component';

describe('PostModerationModalComponent', () => {
  let fixture: ComponentFixture<PostModerationModalComponent>;
  let host: HTMLElement;
  let confirmed: string[];

  const open = (action: PostModerationDialogAction): void => {
    fixture.componentRef.setInput('action', action);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostModerationModalComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(PostModerationModalComponent);
    fixture.componentRef.setInput('action', 'CLOSE');
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;

    confirmed = [];
    fixture.componentInstance.confirmed.subscribe(reason => confirmed.push(reason));
  });

  function type(text: string): void {
    const field = host.querySelector<HTMLTextAreaElement>('generic-textarea textarea');
    if (!field) throw new Error('Reason textarea not rendered');
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function button(text: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === text,
    );
    if (!found) throw new Error(`Button "${text}" not rendered`);
    return found;
  }

  it('requires a reason before running the action', () => {
    open('CLOSE');

    button('Cerrar pregunta').click();
    fixture.detectChanges();

    expect(host.querySelector('generic-textarea .tpi-err')?.textContent).toContain(
      'El motivo es obligatorio',
    );
    expect(confirmed).toEqual([]);
  });

  it('hands the trimmed reason to the host', () => {
    open('REOPEN');
    type('   ya se resolvió por otra vía   ');

    button('Reabrir pregunta').click();
    fixture.detectChanges();

    expect(confirmed).toEqual(['ya se resolvió por otra vía']);
  });

  const explanations: [PostModerationDialogAction, string][] = [
    ['CLOSE', 'deja de admitir nuevas respuestas'],
    ['REOPEN', 'vuelve a estar abierta'],
    ['LOCK', 'queda congelada'],
    ['UNLOCK', 'estado que tenía antes de bloquearla'],
    ['FEATURE', 'aparece primera en su foro'],
    ['UNFEATURE', 'pierde la marca'],
  ];

  for (const [action, text] of explanations) {
    it(`explains what ${action} does`, () => {
      open(action);

      expect(host.textContent).toContain(text);
    });
  }

  it('shows the failure the host answered as a danger callout', () => {
    fixture.componentRef.setInput('errorKey', 'community.postModeration.errors.conflict');
    open('LOCK');

    expect(host.querySelector('generic-callout[tone="danger"]')?.textContent).toContain(
      'cambió mientras la mirabas',
    );
  });

  it('disables the confirm button while the action is being sent', () => {
    fixture.componentRef.setInput('submitting', true);
    open('CLOSE');

    expect(button('Cerrar pregunta').disabled).toBe(true);
  });

  it('starts over when the dialog closes', () => {
    open('CLOSE');
    type('algo');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    expect(host.querySelector<HTMLTextAreaElement>('generic-textarea textarea')?.value).toBe('');
  });
});
