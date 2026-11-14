import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { onSessionReset } from '../../auth/session-reset';
import { API } from '../../config/api.config';
import { HttpGenericService } from '../../http/http-generic.service';
import { skipErrorToast } from '../../interceptors/auth.interceptor';
import { httpStatusOf } from '../../models/problem-details.model';

export type HelpStepImageState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly url: string }
  | { readonly status: 'missing' }
  | { readonly status: 'failed' };

@Injectable({ providedIn: 'root' })
export class HelpStepImageService {
  private readonly http = inject(HttpGenericService);
  private readonly state = signal<ReadonlyMap<string, HelpStepImageState>>(new Map());
  private readonly downloads = new Map<string, Subscription>();
  readonly sources = this.state.asReadonly();

  constructor() {
    onSessionReset(() => this.reset());
  }

  preload(id: string): void {
    if (this.state().has(id)) return;
    this.set(id, { status: 'loading' });
    const download = this.http
      .getBlob(API.helpStepImage(id), { context: skipErrorToast() })
      .subscribe({
        next: blob => this.set(id, { status: 'ready', url: URL.createObjectURL(blob) }),
        error: (error: unknown) =>
          this.set(id, httpStatusOf(error) === 404 ? { status: 'missing' } : { status: 'failed' }),
      });
    this.downloads.set(id, download);
    download.add(() => this.downloads.delete(id));
  }

  reset(): void {
    this.downloads.forEach(download => download.unsubscribe());
    this.downloads.clear();
    for (const source of this.state().values()) {
      if (source.status === 'ready') URL.revokeObjectURL(source.url);
    }
    this.state.set(new Map());
  }

  private set(id: string, source: HelpStepImageState): void {
    this.state.update(current => new Map(current).set(id, source));
  }
}
