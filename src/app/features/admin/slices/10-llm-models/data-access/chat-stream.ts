/** A token usage report, when the stream carries one. */
export interface ChatTokens {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** What the administrator chat of llm-service streams. */
export type ChatStreamEvent =
  | { readonly type: 'delta'; readonly text: string }
  | { readonly type: 'done'; readonly tokens?: ChatTokens }
  | { readonly type: 'error'; readonly message: string };

/** What the SSE parser read and what is left for the next chunk. */
export interface ParsedSse {
  readonly events: readonly ChatStreamEvent[];
  readonly rest: string;
  /** Type of the last event read (or of the previous chunk), so text-only blocks can continue it. */
  readonly lastType: ChatStreamEvent['type'] | null;
}

/** A message was empty: the chat never reaches llm-service. */
export class EmptyChatMessageError extends Error {
  constructor() {
    super('The chat message is empty');
    this.name = 'EmptyChatMessageError';
  }
}

const EVENT_BOUNDARY = /\r?\n\r?\n/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const tokenCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

/**
 * Reads the token usage of a `done` event. llm-service sends no usage today, so a `done` with an
 * empty payload simply carries none; the tolerant read keeps working if it starts sending it.
 *
 * @param payload data of the event
 * @returns the usage, or undefined when the event carries none
 */
function tokensOf(payload: string): ChatTokens | undefined {
  if (!payload.trim()) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(payload);
    if (!isRecord(value)) {
      return undefined;
    }
    const inputTokens = tokenCount(value['inputTokens'] ?? value['input_tokens']);
    const outputTokens = tokenCount(value['outputTokens'] ?? value['output_tokens']);
    return inputTokens !== undefined && outputTokens !== undefined
      ? { inputTokens, outputTokens }
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A `delta` carries the provider text as-is. It is read as a JSON envelope only when it clearly
 * is one (an object with a `text` string), so a reply that happens to be JSON keeps its text.
 *
 * @param payload data of the event
 * @returns the text of the delta
 */
function deltaText(payload: string): string {
  try {
    const value: unknown = JSON.parse(payload);
    if (isRecord(value) && typeof value['text'] === 'string') {
      return value['text'];
    }
  } catch {
    // The common case: the provider text is not JSON.
  }
  return payload;
}

/** One SSE block split into its fields, before deciding whether it is an event at all. */
interface SseBlock {
  /** The `event:` name, or null when the block has no such field. */
  readonly name: string | null;
  readonly data: readonly string[];
  /** The block as it arrived, so a block that is only text can be kept verbatim. */
  readonly raw: string;
}

/**
 * @param block one complete SSE block, without its blank line
 * @returns the fields of the block
 */
function readBlock(block: string): SseBlock {
  let name: string | null = null;
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) {
      continue;
    }
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1);
    if (field === 'event') {
      name = value.startsWith(' ') ? value.slice(1) : value;
    } else if (field === 'data') {
      // llm-service writes `data:` with no separator space, so the value is kept verbatim: a
      // leading space of the provider text is part of the answer, not SSE formatting.
      data.push(value);
    }
  }
  return { name, data, raw: block };
}

/**
 * @param block the fields of one block
 * @returns the event it describes, or null for comments, unnamed messages and unknown events
 */
function toEvent(block: SseBlock): ChatStreamEvent | null {
  const payload = block.data.join('\n');
  switch (block.name) {
    case 'delta':
      return { type: 'delta', text: deltaText(payload) };
    case 'done': {
      const tokens = tokensOf(payload);
      return tokens ? { type: 'done', tokens } : { type: 'done' };
    }
    case 'error':
      return { type: 'error', message: payload };
    default:
      return null;
  }
}

/**
 * @param block a block with no fields
 * @returns its text, without the comment lines that the stream may interleave
 */
function textOnly(block: SseBlock): string {
  return block.raw
    .split(/\r?\n/)
    .filter(line => !line.startsWith(':'))
    .join('\n');
}

/**
 * Reads the events of an SSE stream that arrives in chunks. It keeps the incomplete tail so the
 * next chunk can finish it, and tolerates CRLF, comments and multi-line data.
 *
 * llm-service writes the provider text verbatim into `data:`, so a reply with a blank line inside
 * it arrives as a block with no fields at all. That block continues the previous `delta` instead
 * of being dropped: losing half an answer silently is worse than one extra paragraph break.
 *
 * @param buffer everything received so far that was not parsed yet
 * @param previousType type of the last event of the previous chunk, so text that continues a delta
 *                     is still recognised after a chunk boundary
 * @returns the complete events, the tail waiting for more data and the last type read
 */
export function parseSse(
  buffer: string,
  previousType: ChatStreamEvent['type'] | null = null,
): ParsedSse {
  const blocks = buffer.split(EVENT_BOUNDARY);
  const rest = blocks.pop() ?? '';
  const events: ChatStreamEvent[] = [];
  let lastType = previousType;
  for (const block of blocks) {
    const read = readBlock(block);
    if (read.name === null && read.data.length === 0) {
      const continuation = textOnly(read);
      if (lastType === 'delta' && continuation.trim()) {
        events.push({ type: 'delta', text: `\n\n${continuation}` });
      }
      continue;
    }
    const event = toEvent(read);
    if (event) {
      events.push(event);
      lastType = event.type;
    }
  }
  return { events, rest, lastType };
}
