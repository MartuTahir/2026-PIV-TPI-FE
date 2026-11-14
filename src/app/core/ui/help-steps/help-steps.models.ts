export interface HelpStepZone {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface HelpStepImage {
  readonly id: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly zones: readonly HelpStepZone[];
}

export interface HelpStep {
  readonly kind: 'LOCATION' | 'STEP';
  readonly number: number;
  readonly text: string;
  readonly details?: readonly string[];
  readonly image?: HelpStepImage;
}

export interface HelpGuide {
  readonly featureNumber: string;
  readonly title: string;
  readonly purpose?: string;
  readonly stepCount: number;
  readonly location: readonly string[];
  readonly route?: string;
  readonly note?: string;
  readonly steps: readonly HelpStep[];
  readonly suggestions: readonly { readonly label: string; readonly message: string }[];
}
