/** Tab of the floating chat panel. */
export type ChatPanelTab = 'individual' | 'group';

/** What the floating chat panel shows: a list or an open conversation. */
export type ChatPanelView = 'list' | 'conversation';

/** Conversation the floating chat panel is showing. */
export type ChatPanelTarget =
  | { readonly kind: 'direct'; readonly conversationId: string }
  | { readonly kind: 'course'; readonly courseId: string };
