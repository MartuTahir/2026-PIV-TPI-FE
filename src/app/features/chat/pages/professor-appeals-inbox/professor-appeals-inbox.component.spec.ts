import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpResourceRef } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem } from '../../data-access/appeals.models';
import { ProfessorAppealsInboxComponent } from './professor-appeals-inbox.component';

class StubAppealsService {
  readonly mockValue: WritableSignal<AppealQueueItem[] | undefined> = signal([]);
  readonly mockIsLoading: WritableSignal<boolean> = signal(false);
  readonly mockError: WritableSignal<unknown> = signal(undefined);
  reloadCallCount = 0;
  resolveAppeal = (): unknown => of({});

  getAppealsResource(): HttpResourceRef<AppealQueueItem[] | undefined> {
    return {
      value: this.mockValue,
      isLoading: this.mockIsLoading,
      error: this.mockError,
      status: signal(2),
      reload: (): boolean => {
        this.reloadCallCount++;
        return true;
      },
      destroy: (): void => undefined,
    } as unknown as HttpResourceRef<AppealQueueItem[] | undefined>;
  }
}

function stubTokenStore(isAuthorized: boolean): {
  roles: () => Role[];
  isAdmin: () => boolean;
  isAuthenticated: () => boolean;
} {
  return {
    roles: (): Role[] => (isAuthorized ? ['PROFESSOR'] : ['STUDENT']),
    isAdmin: (): boolean => false,
    isAuthenticated: (): boolean => true,
  };
}

describe('ProfessorAppealsInboxComponent (T05)', () => {
  let fixture: ComponentFixture<ProfessorAppealsInboxComponent>;
  let component: ProfessorAppealsInboxComponent;
  let appealsService: StubAppealsService;

  const sampleAppeal: AppealQueueItem = {
    appealId: 'app-1',
    messageId: 'msg-1',
    studentId: 'stu-1',
    studentName: 'Lucas Rojo',
    studentLegajo: '112345',
    blockedContent: 'Mensaje de prueba',
    detectedCategory: 'OFFENSIVE_LANGUAGE',
    severity: 'MEDIUM',
    appealReason: 'Descargo docente',
    previousMessage: 'Prev msg',
    nextMessage: 'Next msg',
    status: 'PENDING',
    createdAt: '2026-10-09T18:00:00Z',
  };

  async function createComponent(
    isAuthorized = true,
    courseParam: string | null = 'course-101',
  ): Promise<void> {
    appealsService = new StubAppealsService();

    await TestBed.configureTestingModule({
      imports: [ProfessorAppealsInboxComponent],
      providers: [
        { provide: AppealsService, useValue: appealsService },
        { provide: TokenStoreService, useValue: stubTokenStore(isAuthorized) },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(courseParam ? { courseId: courseParam } : {}),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfessorAppealsInboxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('renders BR-01 access denied callout if user is STUDENT', async () => {
    await createComponent(false);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso Denegado (BR-01)');
    expect(compiled.textContent).toContain('restringida exclusivamente a usuarios con rol Docente');
  });

  it('renders empty state when there are no pending appeals', async () => {
    await createComponent(true);
    appealsService.mockValue.set([]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sin apelaciones pendientes');
    expect(compiled.textContent).toContain(
      'No hay mensajes bloqueados que requieran dictamen pedagógico',
    );
  });

  it('renders appeals list when pending items exist', async () => {
    await createComponent(true);
    appealsService.mockValue.set([sampleAppeal]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('1 apelación pendiente');
    expect(compiled.textContent).toContain('Lucas Rojo');
    expect(compiled.textContent).toContain('Mensaje de prueba');
  });

  it('renders spinner while resource is loading', async () => {
    await createComponent(true);
    appealsService.mockIsLoading.set(true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const spinner = root.querySelector('generic-spinner');
    expect(spinner).not.toBeNull();
  });

  it('renders error callout and reloads when retry button is clicked', async () => {
    await createComponent(true);
    appealsService.mockError.set(new Error('Network error'));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Error al cargar la cola de apelaciones');

    component.refreshAppeals();
    expect(appealsService.reloadCallCount).toBe(3);
  });

  it('opens resolution modal with ACCEPTED verdict when onAcceptAppeal is triggered', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    expect(component.isResolutionModalOpen()).toBe(true);
    expect(component.selectedAppeal()).toEqual(sampleAppeal);
    expect(component.selectedAction()).toBe('ACCEPTED');
  });

  it('opens resolution modal with REJECTED verdict when onRejectAppeal is triggered', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    expect(component.isResolutionModalOpen()).toBe(true);
    expect(component.selectedAppeal()).toEqual(sampleAppeal);
    expect(component.selectedAction()).toBe('REJECTED');
  });

  it('reloads queue and resets selected state when modal resolves', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
    });

    expect(component.selectedAppeal()).toBeNull();
    expect(component.selectedAction()).toBeNull();
    expect(appealsService.reloadCallCount).toBe(3);
  });

  it('keeps the course field in the compact inbox when no course is bound', async () => {
    await createComponent(true, null);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('courseIdInput', null);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#course-id-input')).not.toBeNull();
    expect(compiled.textContent).toContain('Seleccione una comisión');
  });

  it('hides the course field in the compact inbox when the panel already chose one', async () => {
    await createComponent(true, null);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('courseIdInput', 'course-101');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('#course-id-input')).toBeNull();
  });

  it('moves an accepted appeal to the history with the teacher comment', async () => {
    await createComponent(true);
    component.onAcceptAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'El contexto era de la clase.',
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const row = compiled.querySelector('.history-row--pass');
    expect(row?.textContent).toContain('Lucas Rojo');
    expect(row?.textContent).toContain('Pasó');
    expect(row?.textContent).toContain('El contexto era de la clase.');
    expect(compiled.querySelector('.history-row__status--pass')).not.toBeNull();
  });

  it('marks a rejected appeal in red in the history', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onAppealResolved({
      appealId: 'app-1',
      status: 'REJECTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'Sigue fuera de lugar.',
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.history-row--block')?.textContent).toContain('No pasó');
    expect(compiled.querySelector('.history-row__status--block')).not.toBeNull();
  });

  it('resets selected state when modal cancellation is received', async () => {
    await createComponent(true);
    component.onRejectAppeal(sampleAppeal);

    component.onResolutionModalCancelled();

    expect(component.selectedAppeal()).toBeNull();
    expect(component.selectedAction()).toBeNull();
  });
});
