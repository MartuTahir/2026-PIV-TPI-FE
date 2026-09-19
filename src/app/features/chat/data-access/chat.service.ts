import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Channel, ChatMessage } from './chat.models';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getChannels(courseId: string): Observable<Channel[]> {
    return this.http.get<Channel[]>(`${this.apiUrl}/api/v1/courses/${courseId}/chat/channels`);
  }

  getMessages(courseId: string, channelId: string): Observable<ChatMessage[]> {
    return this.http.get<ChatMessage[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/chat/channels/${channelId}/messages`,
    );
  }

  sendMessage(courseId: string, channelId: string, text: string): Observable<ChatMessage> {
    return this.http.post<ChatMessage>(
      `${this.apiUrl}/api/v1/courses/${courseId}/chat/channels/${channelId}/messages`,
      { text },
    );
  }
}
