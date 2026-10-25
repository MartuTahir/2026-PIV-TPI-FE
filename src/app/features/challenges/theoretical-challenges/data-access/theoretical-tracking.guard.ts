import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { HttpGenericService } from '../../../../core/http';
import { inlineErrors } from '../../data-access/challenge-error-message';
import { ChallengeCatalog } from '../../types/challenge-response';

/** Selecciona el seguimiento teórico; los prácticos continúan con la ruta compartida. */
export const theoreticalTrackingGuard: CanMatchFn = (_route, segments) =>
  inject(HttpGenericService)
    .get<ChallengeCatalog>('/engine-challenge/challenges/' + encodeURIComponent(segments[0].path), {
      context: inlineErrors(),
    })
    .pipe(
      map(challenge => challenge.type === 'THEORETICAL'),
      catchError(() => of(false)),
    );
