import {
  PersonalKeyActivation,
  PersonalKeyUse,
} from '../../admin/slices/10-llm-models/data-access/function-models.models';

/** How a use of a personal key stands for the teacher looking at it. */
export interface PersonalKeyRow {
  readonly use: PersonalKeyUse;
  readonly state: 'platform' | 'mine' | 'other';
  readonly activation: PersonalKeyActivation | null;
  /** What the use runs with, in words. */
  readonly summary: string;
  /** The key failed recently (owner only), already worded. */
  readonly failure: string;
}
