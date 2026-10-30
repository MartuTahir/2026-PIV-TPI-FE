import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  ApiError,
  ERROR_MESSAGES,
  ErrorTypeSlug,
  ProblemDetails,
  problemSlug,
} from '../../../../core/models/problem-details.model';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeStatus } from '../../types/challenge-response';
import { ChallengeDeleteModalComponent } from './challenge-delete-modal.component';

const mockArchivedChallenge: Challenge = {
  id: 'challenge-123',
  authorId: 'author-1',
  type: 'PRACTICAL',
  status: 'ARCHIVED',
  incomplete: false,
  currentVersion: 1,
  title: 'Introducción a Algoritmos',
  description: 'Resolver ejercicios básicos',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T00:00:00Z',
};

class ChallengesServiceStub {
  lastId: string | undefined;
  lastStatus: ChallengeStatus | undefined;
  callCount = 0;
  shouldFail = false;
  failureError: unknown = { error: { detail: 'Error al archivar desafío en el servidor.' } };
  pending: Subject<Challenge> | null = null;

  updateChallengeStatus(id: string, status: ChallengeStatus): Observable<Challenge> {
    this.callCount += 1;
    this.lastId = id;
    this.lastStatus = status;

    if (this.pending) {
      return this.pending;
    }
    if (this.shouldFail) {
      return throwError(() => this.failureError);
    }
    return of({ ...mockArchivedChallenge, id, status });
  }
}

describe('ChallengeDeleteModalComponent', () => {
  let component: ChallengeDeleteModalComponent;
  let fixture: ComponentFixture<ChallengeDeleteModalComponent>;
  let serviceStub: ChallengesServiceStub;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const dialog = (): HTMLElement | null =>
    host().querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]');
  const buttons = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'));

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();

    await TestBed.configureTestingModule({
      imports: [ChallengeDeleteModalComponent],
      providers: [{ provide: ChallengesService, useValue: serviceStub }, provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeDeleteModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('challengeId', 'challenge-123');
    fixture.componentRef.setInput('challengeTitle', 'Introducción a Algoritmos');
    fixture.detectChanges();
  });

  it('initializes with inputs and default state', () => {
    expect(component.open()).toBe(true);
    expect(component.challengeId()).toBe('challenge-123');
    expect(component.challengeTitle()).toBe('Introducción a Algoritmos');
    expect(component.isDeleting()).toBe(false);
  });

  it('asks to archive the named challenge and explains that archiving cannot be undone', () => {
    const panel = dialog();
    expect(panel).not.toBeNull();
    expect(panel?.querySelector('h2')?.textContent).toContain(
      '¿Archivar «Introducción a Algoritmos»?',
    );
    expect(panel?.textContent).toContain('Archivados');
    expect(panel?.textContent).toContain('no permite desarchivarlo');
    expect(panel?.textContent).not.toContain('Eliminar');
  });

  it('renders a destructive confirmation: red archive button, focus starts on cancel', () => {
    const [cancel, confirm] = buttons();
    expect(cancel.textContent).toContain('Cancelar');
    expect(confirm.textContent).toContain('Archivar desafío');
    expect(confirm.closest('generic-button')?.getAttribute('autofocus')).toBeNull();
    expect(cancel.closest('generic-button')?.hasAttribute('autofocus')).toBe(true);
  });

  it('closes and emits cancelled from the cancel button without archiving', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });

    buttons()[0].click();
    fixture.detectChanges();

    expect(cancelledEmitted).toBe(true);
    expect(component.open()).toBe(false);
    expect(dialog()).toBeNull();
    expect(serviceStub.callCount).toBe(0);
  });

  it('archives from the confirm button, closing first and emitting confirmed then deleted', () => {
    const events: string[] = [];
    let deletedResult: Challenge | undefined;
    component.confirmed.subscribe(() => events.push('confirmed'));
    component.deleted.subscribe(res => {
      events.push('deleted');
      deletedResult = res;
    });

    buttons()[1].click();
    fixture.detectChanges();

    expect(component.open()).toBe(false);
    expect(dialog()).toBeNull();
    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastId).toBe('challenge-123');
    expect(serviceStub.lastStatus).toBe('ARCHIVED');
    expect(component.isDeleting()).toBe(false);
    expect(events).toEqual(['confirmed', 'deleted']);
    expect(deletedResult?.status).toBe('ARCHIVED');
    expect(deletedResult?.id).toBe('challenge-123');
  });

  it('ignores a second confirmation while the archive request is pending', () => {
    serviceStub.pending = new Subject<Challenge>();

    component.onConfirm();
    component.onConfirm();

    expect(serviceStub.callCount).toBe(1);
    expect(component.isDeleting()).toBe(true);
    serviceStub.pending.next(mockArchivedChallenge);
    serviceStub.pending.complete();
    expect(component.isDeleting()).toBe(false);
  });

  it('reports an invalid id through failed without calling the engine', () => {
    fixture.componentRef.setInput('challengeId', '');
    fixture.detectChanges();
    let failure: string | undefined;
    component.failed.subscribe(message => (failure = message));

    component.onConfirm();

    expect(failure).toBe('Identificador de desafío no válido.');
    expect(serviceStub.callCount).toBe(0);
  });

  it('reports a raw backend refusal through the localized fallback, not its detail (UUID-011)', () => {
    serviceStub.shouldFail = true;
    serviceStub.failureError = {
      error: { detail: 'No se puede archivar un desafío con entregas activas.' },
    };
    let failure: string | undefined;
    let deletedEmitted = false;
    component.failed.subscribe(message => (failure = message));
    component.deleted.subscribe(() => (deletedEmitted = true));

    component.onConfirm();

    expect(serviceStub.callCount).toBe(1);
    expect(component.isDeleting()).toBe(false);
    expect(deletedEmitted).toBe(false);
    expect(failure).toBe('No pudimos archivar el desafío. Volvé a intentar.');
  });

  it('falls back to the archive error text when the error detail is missing', () => {
    serviceStub.shouldFail = true;
    serviceStub.failureError = {};
    let failure: string | undefined;
    component.failed.subscribe(message => (failure = message));

    component.onConfirm();

    expect(failure).toBe('No pudimos archivar el desafío. Volvé a intentar.');
  });

  describe('archive failures by engine cause', () => {
    const fallback = 'No pudimos archivar el desafío. Volvé a intentar.';
    const engineDetail = 'Challenge challenge-123 cannot change from ARCHIVED to ARCHIVED.';

    /** Engine refusal as the auth interceptor hands it over: a `type` slug, no `code`. */
    const engineError = (status: number, slug: string): ApiError => {
      const problem: ProblemDetails = {
        type: `https://tpi.utn.frc/errors/${slug}`,
        title: 'Engine title',
        status,
        detail: engineDetail,
        instance: '/api/engine-challenge/challenges/challenge-123/estado',
        requestId: 'request-1',
      };
      return new ApiError(problem, problemSlug(problem));
    };

    const failWith = (error: unknown): string | undefined => {
      serviceStub.shouldFail = true;
      serviceStub.failureError = error;
      let failure: string | undefined;
      component.failed.subscribe(message => (failure = message));
      component.onConfirm();
      return failure;
    };

    const agreedCauses: readonly (readonly [number, ErrorTypeSlug])[] = [
      [403, 'access-denied'],
      [404, 'resource-not-found'],
      [409, 'invalid-state-transition'],
      [401, 'not-authenticated'],
      [503, 'service-unavailable'],
    ];
    for (const [status, slug] of agreedCauses) {
      it(`shows the agreed text of a ${status} ${slug} refusal, not the engine detail`, () => {
        const failure = failWith(engineError(status, slug));

        expect(failure).toBe(ERROR_MESSAGES[slug]);
        expect(failure).not.toContain(engineDetail);
      });
    }

    it('says the teacher has no permission when the engine answers access-denied', () => {
      expect(failWith(engineError(403, 'access-denied'))).toBe(
        'No tenés permisos para realizar esta acción.',
      );
    });

    it('falls back to the archive text for an unexpected engine error', () => {
      const failure = failWith(engineError(500, 'unexpected-error'));

      expect(failure).toBe(fallback);
      expect(failure).not.toContain(engineDetail);
    });

    it('falls back to the archive text when there is no connection', () => {
      const offline = new HttpErrorResponse({
        status: 0,
        statusText: 'Unknown Error',
        error: new ProgressEvent('error'),
      });

      expect(failWith(offline)).toBe(fallback);
    });
  });
});
