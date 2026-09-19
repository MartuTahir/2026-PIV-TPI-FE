export enum SurveyType {
  COURSE = 'COURSE',
  PLATFORM = 'PLATFORM',
}

export interface Survey {
  id: string;
  title: string;
  type: SurveyType;
}

export interface SurveyResponse {
  surveyId: string;
  stars: number;
  comment: string;
}
