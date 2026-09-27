import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ParameterHistoryEntry } from './parameter-history.model';

@Injectable({ providedIn: 'root' })
export class ParameterHistoryService {
  private readonly http = inject(HttpClient);

  getHistory(key: string): Observable<ParameterHistoryEntry[]> {
    return this.http.get<ParameterHistoryEntry[]>(`/api/administration/parameters/${key}/history`);
  }
}
