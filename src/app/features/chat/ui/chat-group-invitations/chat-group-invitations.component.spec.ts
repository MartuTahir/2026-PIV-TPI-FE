import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GroupInvitation } from '../../data-access/chat.models';
import { ChatGroupInvitationsComponent } from './chat-group-invitations.component';

function invitation(invitationId: string, inviterName: string | null): GroupInvitation {
  return {
    invitationId,
    channelId: `group-${invitationId}`,
    groupTitle: 'Estudio',
    inviterId: 'ana',
    inviterName,
    invitedAt: '2026-10-23T12:00:00Z',
  };
}

describe('ChatGroupInvitationsComponent', () => {
  let fixture: ComponentFixture<ChatGroupInvitationsComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const buttons = (selector: string): HTMLButtonElement[] =>
    Array.from(element().querySelectorAll<HTMLButtonElement>(`${selector} button`));

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatGroupInvitationsComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatGroupInvitationsComponent);
    fixture.componentRef.setInput('invitations', [
      invitation('inv-1', 'Ana Gómez'),
      invitation('inv-2', null),
    ]);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('says who invited the person to which group, and how many are waiting', () => {
    const text = element().textContent ?? '';

    expect(element().querySelector('section')?.getAttribute('aria-label')).toBe(
      'Invitaciones a grupos',
    );
    expect(text).toContain('(2)');
    expect(text).toContain('Ana Gómez te invitó a Estudio');
    expect(text).toContain('Alguien te invitó a Estudio');
  });

  it('emits the invitation the person accepts or declines', () => {
    const accepted = vi.fn();
    const declined = vi.fn();
    fixture.componentInstance.accept.subscribe(accepted);
    fixture.componentInstance.decline.subscribe(declined);

    buttons('.invitations__accept')[0].click();
    buttons('.invitations__decline')[1].click();

    expect(accepted).toHaveBeenCalledWith(expect.objectContaining({ invitationId: 'inv-1' }));
    expect(declined).toHaveBeenCalledWith(expect.objectContaining({ invitationId: 'inv-2' }));
  });

  it('holds the buttons of an invitation whose answer is in flight', () => {
    fixture.componentRef.setInput('pendingIds', new Set(['inv-1']));
    fixture.detectChanges();

    expect(buttons('.invitations__accept').map(button => button.disabled)).toEqual([true, false]);
    expect(buttons('.invitations__decline').map(button => button.disabled)).toEqual([true, false]);
  });
});
