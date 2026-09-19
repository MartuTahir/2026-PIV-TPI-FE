import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { GlobalParameter, LlmProvider } from './admin.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getParameters(): Observable<GlobalParameter[]> {
    return this.http.get<GlobalParameter[]>(`${this.apiUrl}/api/v1/admin/parameters`);
  }

  updateParameter(key: string, value: string): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/api/v1/admin/parameters/${key}`, { value });
  }

  getLlmProviders(): Observable<LlmProvider[]> {
    return this.http.get<LlmProvider[]>(`${this.apiUrl}/api/v1/admin/llm-providers`);
  }
}
