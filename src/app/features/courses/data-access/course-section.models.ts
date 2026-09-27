/** A section returned by the Course service. */
export interface CourseSectionItem {
  id: string;
  courseCohortId: string;
  title: string;
  description?: string;
  orderIndex: number;
  isVisible: boolean;
  isActive: boolean;
  activeActivityCount: number;
  createdAt?: string;
  updatedAt?: string;
}

/** Paginated wire response for a cohort's sections. */
export interface CourseSectionPageResponse {
  content: CourseSectionItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Local-only section presentation settings until the section ABM exposes settings. */
export interface MockSectionSettings {
  accentColor: string;
  content: string;
  displayStyle: 'CARD' | 'BANNER' | 'COMPACT';
}

/** Editable section projection used by the temporary section UI. */
export interface MockEditableSection extends CourseSectionItem {
  settings: MockSectionSettings;
  /** True only for local examples shown when no backend section is available. */
  isMock?: boolean;
}

export type RestrictionOperator = 'ALL' | 'ANY';
export type RestrictionOnUnmet = 'HIDDEN' | 'LOCKED';
export type RestrictionConditionType = 'DATE' | 'GROUP';

export interface RestrictionCondition {
  type: RestrictionConditionType;
  from?: string;
  until?: string;
  cohortGroupId?: string;
}

/** Exact request/response body of the section restriction API. */
export interface SectionRestrictionConfiguration {
  operator: RestrictionOperator;
  onUnmet: RestrictionOnUnmet;
  conditions: RestrictionCondition[];
}

export const EMPTY_SECTION_RESTRICTIONS: SectionRestrictionConfiguration = {
  operator: 'ALL',
  onUnmet: 'LOCKED',
  conditions: [],
};
