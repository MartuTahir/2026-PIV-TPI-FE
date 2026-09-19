import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Balance, Transaction } from './bank.models';

@Injectable({ providedIn: 'root' })
export class BankService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getBalance(courseId: string): Observable<Balance> {
    return this.http.get<Balance>(`${this.apiUrl}/api/v1/courses/${courseId}/bank/balance`);
  }

  getTransactions(courseId: string): Observable<Transaction[]> {
    return this.http.get<Transaction[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/bank/transactions`,
    );
  }
}
