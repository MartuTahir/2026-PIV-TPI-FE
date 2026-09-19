export enum SectionStatus {
  LOCKED = 'LOCKED',
  UNLOCKED = 'UNLOCKED',
  COMPLETED = 'COMPLETED',
}

export interface RoadmapSection {
  id: string;
  title: string;
  status: SectionStatus;
}

export interface Roadmap {
  id: string;
  courseId: string;
  sections: RoadmapSection[];
}

export interface PlayerLevel {
  level: number;
  xpNeeded: number;
}
