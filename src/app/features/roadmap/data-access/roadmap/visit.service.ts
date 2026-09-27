import { Injectable } from '@angular/core';

interface Progress {
  v: string[]; // finished attachments (Finish button)
  p: string[]; // tower challenges passed (moduleId)
}

function migrate(raw: string | null): Progress {
  if (!raw) return { v: [], p: [] };
  try {
    const j = JSON.parse(raw) as Progress | string[];
    if (Array.isArray(j)) return { v: j, p: [] };
    return { v: j.v ?? [], p: j.p ?? [] };
  } catch {
    return { v: [], p: [] };
  }
}

@Injectable({ providedIn: 'root' })
export class VisitService {
  // Storage keys frozen (phase 5): renaming them would orphan saved progress.
  private k = (courseId: string): string => `educa.visited.${courseId}`;

  private read(courseId: string): Progress {
    try {
      return migrate(localStorage.getItem(this.k(courseId)));
    } catch {
      return { v: [], p: [] };
    }
  }

  private write(courseId: string, p: Progress): void {
    try {
      localStorage.setItem(this.k(courseId), JSON.stringify(p));
    } catch {
      /* ignore */
    }
  }

  list(courseId: string): string[] {
    return this.read(courseId).v;
  }

  mark(courseId: string, id: string): string[] {
    const p = this.read(courseId);
    if (!p.v.includes(id)) {
      p.v.push(id);
      this.write(courseId, p);
    }
    return p.v;
  }

  passed(courseId: string): string[] {
    return this.read(courseId).p;
  }

  pass(courseId: string, nodeId: string): string[] {
    const p = this.read(courseId);
    if (!p.p.includes(nodeId)) {
      p.p.push(nodeId);
      this.write(courseId, p);
    }
    return p.v;
  }
}
