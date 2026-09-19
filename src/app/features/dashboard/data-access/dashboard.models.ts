export interface CourseProgress {
  courseId: string;
  progressPercentage: number;
}

export interface DashboardOverview {
  activeCourses: number;
  totalXp: number;
  lives: number;
  progress: CourseProgress[];
}
