import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { ApiResponse } from '../../../../core/models';
import type { AvatarModularConfig } from '../../../harbor/data-access/avatar-config';

export interface ProfessorCharacter {
  professorId: string;
  professorName: string;
  avatar: AvatarModularConfig | null;
  dialogues: string[];
}

interface BackendProfessorCharacter {
  professor_id: string;
  professor_name: string;
  avatar: AvatarModularConfig | null;
  dialogues: string[];
}

@Injectable({ providedIn: 'root' })
export class ProfessorCharacterService {
  private readonly http = inject(HttpClient);

  getMyCharacter(): Observable<ProfessorCharacter> {
    return this.http
      .get<ApiResponse<BackendProfessorCharacter>>('/api/roadmap/professors/me/character')
      .pipe(map(res => this.adapt(res.data)));
  }

  saveMyCharacter(
    avatar: AvatarModularConfig,
    dialogues: string[],
  ): Observable<ProfessorCharacter> {
    return this.http
      .put<ApiResponse<BackendProfessorCharacter>>('/api/roadmap/professors/me/character', {
        avatar,
        dialogues,
      })
      .pipe(map(res => this.adapt(res.data)));
  }

  getCourseProfessors(courseId: string): Observable<ProfessorCharacter[]> {
    return this.http
      .get<ApiResponse<BackendProfessorCharacter[]>>(
        `/api/roadmap/courses/${courseId}/professors/characters`,
      )
      .pipe(map(res => (res.data || []).map(item => this.adapt(item))));
  }

  private adapt(raw: BackendProfessorCharacter): ProfessorCharacter {
    return {
      professorId: raw.professor_id,
      professorName: raw.professor_name,
      avatar: raw.avatar,
      dialogues: raw.dialogues || [],
    };
  }
}
