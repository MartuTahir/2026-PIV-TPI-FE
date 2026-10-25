export interface DashboardMetricSummary {
  readonly label: string;
  readonly value: number | string;
  readonly unit?: string;
}

export interface CourseMetricsData {
  readonly totalCourses: number;
  readonly activeCourses: number;
  readonly plannedCourses: number;
  readonly finishedCourses: number;
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
}

export interface UserMetricsData {
  readonly totalUsers: number;
  readonly activeUsers: number;
  readonly roleDistribution: readonly { readonly label: string; readonly value: number }[];
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
}

export interface AccountingMetricsData {
  readonly totalCoins: number;
  readonly totalLives: number;
  readonly courseBalances: readonly {
    readonly courseId: string;
    readonly courseName: string;
    readonly coins: number;
    readonly lives: number;
  }[];
}
