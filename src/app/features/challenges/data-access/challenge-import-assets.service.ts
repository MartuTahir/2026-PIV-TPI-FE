import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Static assets shipped with the challenge import and export dialog. */
@Injectable({ providedIn: 'root' })
export class ChallengeImportAssetsService {
  private readonly http = inject(HttpClient);

  /** JSON template a teacher can fill in and import back. */
  template(): Observable<string> {
    return this.http.get('/assets/challenge-create/plantilla-desafio-practico.json', {
      responseType: 'text',
    });
  }

  /** Markdown instructions to hand to an AI assistant. */
  prompt(): Observable<string> {
    return this.http.get('/assets/challenge-create/prompt-desafio-practico.md', {
      responseType: 'text',
    });
  }
}
