import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { GlobalParameter } from './global-parameter.model';

@Injectable({ providedIn: 'root' })
export class ParametersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/administration/parameters';

  getParameters(): Observable<GlobalParameter[]> {
    return this.http.get<GlobalParameter[]>(this.baseUrl);
  }

  getParameterByKey(key: string): Observable<GlobalParameter> {
    return this.http.get<GlobalParameter>(`${this.baseUrl}/${key}`);
  }
}
