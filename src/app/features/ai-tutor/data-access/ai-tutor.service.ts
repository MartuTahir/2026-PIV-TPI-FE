import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { ChatMessage } from './ai-tutor.models';

@Injectable({ providedIn: 'root' })
export class AiTutorService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  sendMessage(courseId: string, challengeId: string, message: string): Observable<ChatMessage> {
    return this.http.post<ChatMessage>(
      `${this.apiUrl}/api/v1/courses/${courseId}/challenges/${challengeId}/chat`,
      { message },
    );
  }

  getHistory(courseId: string, challengeId: string): Observable<ChatMessage[]> {
    return this.http.get<ChatMessage[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/challenges/${challengeId}/chat/history`,
    );
  }
}
