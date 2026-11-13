import {
  AiResponseEventDetail,
  EVENT_NOT_FOUND,
  EvidenceDetailStateInput,
  isErasedPayloadMarker,
  resolveEvidenceDetailState,
  toEventDetail,
} from './evidence-event-detail.state';

/**
 * Builds a valid detail input, overridable per test.
 * @param overrides input fields to override
 * @returns the detail input
 */
const validInput = (
  overrides: Partial<EvidenceDetailStateInput> = {},
): EvidenceDetailStateInput => ({
  hasValue: false,
  isErasedMarker: false,
  errorSlug: undefined,
  errorStatus: undefined,
  ...overrides,
});

describe('Evidence detail state', () => {
  it('is loading while the read is in flight (no value, no readable error)', () => {
    expect(resolveEvidenceDetailState(validInput())).toBe('loading');
  });

  it('is ready when the payload has a value', () => {
    expect(resolveEvidenceDetailState(validInput({ hasValue: true }))).toBe('ready');
  });

  it('prioritizes the erasure marker over the value', () => {
    expect(resolveEvidenceDetailState(validInput({ hasValue: true, isErasedMarker: true }))).toBe(
      'erased',
    );
  });

  it('is denied on a 403 or access-denied', () => {
    expect(resolveEvidenceDetailState(validInput({ errorStatus: 403 }))).toBe('denied');
    expect(resolveEvidenceDetailState(validInput({ errorSlug: 'access-denied' }))).toBe('denied');
  });

  it('is notFound on a 404, event-not-found or attempt-not-found', () => {
    expect(resolveEvidenceDetailState(validInput({ errorStatus: 404 }))).toBe('notFound');
    expect(resolveEvidenceDetailState(validInput({ errorSlug: EVENT_NOT_FOUND }))).toBe('notFound');
    expect(resolveEvidenceDetailState(validInput({ errorSlug: 'attempt-not-found' }))).toBe(
      'notFound',
    );
  });

  it('is disabled on a 503 or assessment-disabled', () => {
    expect(resolveEvidenceDetailState(validInput({ errorStatus: 503 }))).toBe('disabled');
    expect(resolveEvidenceDetailState(validInput({ errorSlug: 'assessment-disabled' }))).toBe(
      'disabled',
    );
  });

  it('is error on any other readable failure', () => {
    expect(resolveEvidenceDetailState(validInput({ errorStatus: 500 }))).toBe('error');
    expect(resolveEvidenceDetailState(validInput({ errorStatus: 0 }))).toBe('error');
    expect(resolveEvidenceDetailState(validInput({ errorSlug: 'service-unavailable' }))).toBe(
      'error',
    );
  });
});

describe('Erased payload marker guard', () => {
  it('accepts a marker with erased === true', () => {
    expect(isErasedPayloadMarker({ erased: true, erasureEventId: 'erase-1' })).toBe(true);
  });

  it('accepts a marker whose erasureEventId cannot be read, the state is still erased', () => {
    expect(isErasedPayloadMarker({ erased: true })).toBe(true);
  });

  it('rejects ordinary payloads, erased false and non-boolean erased values', () => {
    expect(isErasedPayloadMarker({ path: 'Main.java' })).toBe(false);
    expect(isErasedPayloadMarker({ erased: false })).toBe(false);
    expect(isErasedPayloadMarker({ erased: 'true' })).toBe(false);
  });

  it('rejects null, arrays and scalars', () => {
    expect(isErasedPayloadMarker(null)).toBe(false);
    expect(isErasedPayloadMarker(undefined)).toBe(false);
    expect(isErasedPayloadMarker([{ erased: true }])).toBe(false);
    expect(isErasedPayloadMarker('erased')).toBe(false);
    expect(isErasedPayloadMarker(7)).toBe(false);
  });
});

describe('Event detail view model', () => {
  it('maps FILE_CHANGED with its diff', () => {
    expect(
      toEventDetail('FILE_CHANGED', {
        path: 'src/Main.java',
        op: 'MODIFY',
        linesAdded: 4,
        linesRemoved: 2,
        diff: '@@ -1 +1 @@',
      }),
    ).toEqual({
      kind: 'file-change',
      path: 'src/Main.java',
      op: 'MODIFY',
      linesAdded: 4,
      linesRemoved: 2,
      diff: '@@ -1 +1 @@',
    });
  });

  it('maps FILE_SNAPSHOT and keeps an absent content undefined', () => {
    expect(toEventDetail('FILE_SNAPSHOT', { path: 'pom.xml', contentHash: 'sha256:abc' })).toEqual({
      kind: 'file-snapshot',
      path: 'pom.xml',
      contentHash: 'sha256:abc',
      content: undefined,
    });
  });

  it('maps PTY_COMMAND', () => {
    expect(
      toEventDetail('PTY_COMMAND', {
        command: './mvnw test',
        cwd: '/workspace',
        startedAt: '2026-01-01T00:00:00Z',
      }),
    ).toEqual({
      kind: 'terminal-command',
      command: './mvnw test',
      cwd: '/workspace',
      startedAt: '2026-01-01T00:00:00Z',
    });
  });

  it('maps PTY_OUTPUT including the truncated flag', () => {
    expect(toEventDetail('PTY_OUTPUT', { chunk: 'BUILD OK', truncated: true })).toEqual({
      kind: 'terminal-output',
      chunk: 'BUILD OK',
      truncated: true,
    });
  });

  it('maps RUN_STARTED', () => {
    expect(
      toEventDetail('RUN_STARTED', {
        runId: 'run-1',
        kind: 'BUILD',
        toolchainAlias: 'java-21',
        imageDigest: 'sha256:abc',
        command: './mvnw package',
      }),
    ).toEqual({
      kind: 'run-started',
      runId: 'run-1',
      runKind: 'BUILD',
      toolchainAlias: 'java-21',
      imageDigest: 'sha256:abc',
      command: './mvnw package',
    });
  });

  it('maps RUN_FINISHED with its test summary', () => {
    expect(
      toEventDetail('RUN_FINISHED', {
        runId: 'run-1',
        kind: 'TEST',
        toolchainAlias: 'java-21',
        imageDigest: 'sha256:abc',
        command: './mvnw test',
        exitCode: 1,
        durationMs: 4200,
        terminatedBy: 'TIMEOUT',
        testSummary: { passed: 3, failed: 1, skipped: 2 },
      }),
    ).toEqual({
      kind: 'run-finished',
      runId: 'run-1',
      runKind: 'TEST',
      toolchainAlias: 'java-21',
      imageDigest: 'sha256:abc',
      command: './mvnw test',
      exitCode: 1,
      durationMs: 4200,
      terminatedBy: 'TIMEOUT',
      testSummary: { passed: 3, failed: 1, skipped: 2 },
    });
  });

  it('drops a wrongly-typed test summary instead of inventing counts', () => {
    const withWrongMember = toEventDetail('RUN_FINISHED', { testSummary: { passed: 'many' } });
    const withScalar = toEventDetail('RUN_FINISHED', { testSummary: 'ok' });

    expect(withWrongMember.kind === 'run-finished' && withWrongMember.testSummary).toBe(undefined);
    expect(withScalar.kind === 'run-finished' && withScalar.testSummary).toBe(undefined);
  });

  it('maps the AI_REQUEST v2 fields of contract 08', () => {
    expect(
      toEventDetail('AI_REQUEST', {
        interactionKey: 'key-1',
        aiPolicy: 'ASSISTED',
        attemptMode: 'PRACTICE',
        hintStep: 2,
        intentLabel: 'asks_how_to',
        client: 'assistant',
        initiator: 'STUDENT',
        message: 'hola',
        contextFiles: [{ path: 'src/Main.java', sha256: 'abc' }, 'README.md', 7],
      }),
    ).toEqual({
      kind: 'ai-request',
      interactionKey: 'key-1',
      message: 'hola',
      aiPolicy: 'ASSISTED',
      attemptMode: 'PRACTICE',
      hintStep: 2,
      intentLabel: 'asks_how_to',
      client: 'assistant',
      initiator: 'STUDENT',
      contextFiles: ['src/Main.java', 'README.md'],
    });
  });

  it('maps the turn of an AI_REQUEST and tells a continuation from the question', () => {
    const step = toEventDetail('AI_REQUEST', { turnId: 't-1', continuation: true, message: '' });
    expect(step.kind === 'ai-request' && step.turnId).toBe('t-1');
    expect(step.kind === 'ai-request' && step.continuation).toBe(true);
    const question = toEventDetail('AI_REQUEST', {
      turnId: 't-1',
      continuation: false,
      message: 'hola',
    });
    expect(question.kind === 'ai-request' && question.continuation).toBe(false);
    const old = toEventDetail('AI_REQUEST', { message: 'hola' });
    expect(old.kind === 'ai-request' && old.continuation).toBeUndefined();
  });

  it('maps an AI_TOOL_CALL with its diff and its command', () => {
    expect(
      toEventDetail('AI_TOOL_CALL', {
        toolName: 'apply_patch',
        path: 'src/Main.java',
        linesAdded: 3,
        linesRemoved: 1,
        patch: '@@ -1 +1 @@\n-a\n+b',
        patchTruncated: true,
        turnId: 't-1',
      }),
    ).toEqual({
      kind: 'ai-tool-call',
      toolName: 'apply_patch',
      path: 'src/Main.java',
      linesAdded: 3,
      linesRemoved: 1,
      patch: '@@ -1 +1 @@\n-a\n+b',
      patchTruncated: true,
      turnId: 't-1',
    });
    const terminal = toEventDetail('AI_TOOL_CALL', {
      toolName: 'run_in_terminal',
      command: 'tpi-run test',
    });
    expect(terminal.kind === 'ai-tool-call' && terminal.command).toBe('tpi-run test');
  });

  it('maps who launched a run', () => {
    expect(
      toEventDetail('RUN_STARTED', { runId: 'r1', kind: 'TEST', launchedBy: 'AGENT' }),
    ).toEqual({
      kind: 'run-started',
      runId: 'r1',
      runKind: 'TEST',
      launchedBy: 'AGENT',
    });
  });
  it('maps AI_REQUEST', () => {
    expect(
      toEventDetail('AI_REQUEST', {
        clientRequestId: 'req-1',
        interactionKey: 'key-1',
        aiPolicy: 'TUTOR',
        message: '¿Cómo resuelvo esto?',
        contextDigest: 'digest-1',
      }),
    ).toEqual({
      kind: 'ai-request',
      clientRequestId: 'req-1',
      interactionKey: 'key-1',
      aiPolicy: 'TUTOR',
      message: '¿Cómo resuelvo esto?',
      contextDigest: 'digest-1',
    });
  });

  it('maps AI_RESPONSE keeping the raw state code', () => {
    expect(
      toEventDetail('AI_RESPONSE', {
        interactionKey: 'key-1',
        state: 'blocked',
        message: 'No puedo ayudarte con eso.',
        conversationId: 'conv-1',
        latencyMs: 800,
        llmInteractionId: 'llm-1',
        model: 'tutor-mini',
        tokens: 120,
        guardAction: 'REDACT',
      }),
    ).toEqual({
      kind: 'ai-response',
      interactionKey: 'key-1',
      aiState: 'blocked',
      message: 'No puedo ayudarte con eso.',
      conversationId: 'conv-1',
      latencyMs: 800,
      llmInteractionId: 'llm-1',
      model: 'tutor-mini',
      tokens: 120,
      guardAction: 'REDACT',
    });
  });

  it('maps the provider and the credential scope of an AI_RESPONSE when present', () => {
    const full = toEventDetail('AI_RESPONSE', {
      provider: 'openai',
      model: 'gpt-x',
      credentialScope: 'STUDENT',
    }) as AiResponseEventDetail;
    expect([full.provider, full.model, full.credentialScope]).toEqual([
      'openai',
      'gpt-x',
      'STUDENT',
    ]);
    const bare = toEventDetail('AI_RESPONSE', { model: 'gpt-x' }) as AiResponseEventDetail;
    expect([bare.provider, bare.credentialScope]).toEqual([undefined, undefined]);
  });

  it('reads the credential scope from credential_scope and falls back to the historical field', () => {
    const snake = toEventDetail('AI_RESPONSE', {
      credential_scope: 'COURSE',
      credentialScope: 'STUDENT',
    }) as AiResponseEventDetail;
    const historical = toEventDetail('AI_RESPONSE', {
      credentialScope: 'STUDENT',
    }) as AiResponseEventDetail;
    expect([snake.credentialScope, historical.credentialScope]).toEqual(['COURSE', 'STUDENT']);
  });

  it('keeps only provider and reason of the skipped keys, in either casing', () => {
    const fromRead = toEventDetail('AI_RESPONSE', {
      skipped_keys: [{ provider: 'gemini', reason: 'provider_not_admitted', mask: 'sk-****1234' }],
      classifier_status: 'UNREADABLE',
    }) as AiResponseEventDetail;
    const fromStore = toEventDetail('AI_RESPONSE', {
      skippedKeys: [{ provider: 'openai', reason: 'failing', key: 'sk-secret' }, { provider: 1 }],
    }) as AiResponseEventDetail;
    const none = toEventDetail('AI_RESPONSE', { skipped_keys: [] }) as AiResponseEventDetail;

    expect(fromRead.skippedKeys).toEqual([{ provider: 'gemini', reason: 'provider_not_admitted' }]);
    expect(fromRead.classifierStatus).toBe('UNREADABLE');
    expect(fromStore.skippedKeys).toEqual([{ provider: 'openai', reason: 'failing' }]);
    expect(JSON.stringify([fromRead, fromStore])).not.toContain('sk-');
    expect(none.skippedKeys).toBeUndefined();
  });

  it('maps an AI_POLICY_DENIED token cap block with used, cap and level', () => {
    expect(
      toEventDetail('AI_POLICY_DENIED', {
        aiPolicy: 'AGENT',
        reason: 'TOKEN_CAP',
        client: 'copilot',
        toolName: null,
        assistance: 'AGENT',
        usedTokens: 5200,
        capTokens: 5000,
      }),
    ).toEqual({
      kind: 'ai-policy-denied',
      aiPolicy: 'AGENT',
      reason: 'TOKEN_CAP',
      client: 'copilot',
      assistance: 'AGENT',
      tokenCap: { usedTokens: 5200, capTokens: 5000, assistance: 'AGENT' },
    });
    const snake = toEventDetail('AI_POLICY_DENIED', {
      reason: 'TOKEN_CAP',
      assistance: 'ASSISTED',
      used_tokens: 10,
      cap_tokens: 5,
    }) as { tokenCap?: unknown };
    expect(snake.tokenCap).toEqual({ usedTokens: 10, capTokens: 5, assistance: 'ASSISTED' });
  });

  it('maps the classifier block and leaves other denials without a token cap', () => {
    expect(
      toEventDetail('AI_POLICY_DENIED', {
        reason: 'ASSISTANT_CLASSIFIER_UNAVAILABLE',
        assistance: 'SOCRATIC_TUTOR',
        classifierStatus: 'UNAVAILABLE',
      }),
    ).toEqual({
      kind: 'ai-policy-denied',
      reason: 'ASSISTANT_CLASSIFIER_UNAVAILABLE',
      assistance: 'SOCRATIC_TUTOR',
      classifierStatus: 'UNAVAILABLE',
    });
    expect(
      (toEventDetail('AI_POLICY_DENIED', { reason: 'TURN_CAP' }) as { tokenCap?: unknown })
        .tokenCap,
    ).toBeUndefined();
  });

  it('maps GIT_PUSH_ACCEPTED and keeps the full shas in the model', () => {
    expect(
      toEventDetail('GIT_PUSH_ACCEPTED', {
        ref: 'refs/heads/main',
        oldSha: '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        newSha: '2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        commitCount: 2,
        packBytes: 4096,
        changedFiles: ['A.java', 'B.java'],
        addedLines: 10,
        removedLines: 4,
        clientTrigger: 'SUBMIT',
      }),
    ).toEqual({
      kind: 'push-accepted',
      ref: 'refs/heads/main',
      oldSha: '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      newSha: '2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      commitCount: 2,
      packBytes: 4096,
      changedFiles: ['A.java', 'B.java'],
      addedLines: 10,
      removedLines: 4,
      clientTrigger: 'SUBMIT',
    });
  });

  it('drops non-string members of the changed files list', () => {
    const detail = toEventDetail('GIT_PUSH_ACCEPTED', { changedFiles: ['A.java', 7, null] });

    expect(detail.kind === 'push-accepted' && detail.changedFiles).toEqual(['A.java']);
  });

  it('maps GIT_PUSH_REJECTED', () => {
    expect(
      toEventDetail('GIT_PUSH_REJECTED', {
        ref: 'refs/heads/main',
        reasonCode: 'FORCE_PUSH',
        claimedOldSha: 'aaa',
        claimedNewSha: 'bbb',
      }),
    ).toEqual({
      kind: 'push-rejected',
      ref: 'refs/heads/main',
      pushReason: 'FORCE_PUSH',
      claimedOldSha: 'aaa',
      claimedNewSha: 'bbb',
    });
  });

  it('maps EDITOR_COPY keeping the recorded counts and never a copied excerpt', () => {
    expect(
      toEventDetail('EDITOR_COPY', {
        file: 'src/Main.java',
        range: '1:1-1:20',
        lines: 3,
        characters: 84,
        truncated: false,
        textHash: 'sha256:abc',
      }),
    ).toEqual({
      kind: 'editor-copy',
      file: 'src/Main.java',
      range: '1:1-1:20',
      lines: 3,
      characters: 84,
      textHash: 'sha256:abc',
    });
  });

  it('maps EDITOR_PASTE with the stored text and its size', () => {
    expect(
      toEventDetail('EDITOR_PASTE', {
        file: 'src/Main.java',
        range: '4:1',
        applied: true,
        originalBytes: 1024,
        recordedBytes: 512,
        truncated: true,
        textHash: 'sha256:def',
        content: 'int x = 1;',
        origin: 'external',
      }),
    ).toEqual({
      kind: 'editor-paste',
      file: 'src/Main.java',
      range: '4:1',
      content: 'int x = 1;',
      applied: true,
      originalBytes: 1024,
      recordedBytes: 512,
      truncated: true,
      textHash: 'sha256:def',
    });
  });

  it('renders a missing or wrongly-typed field as absent, never as a throw', () => {
    expect(toEventDetail('PTY_OUTPUT', { chunk: 42, truncated: 'yes' })).toEqual({
      kind: 'terminal-output',
      chunk: undefined,
      truncated: undefined,
    });
    expect(toEventDetail('FILE_CHANGED', null)).toEqual({
      kind: 'file-change',
      path: undefined,
      op: undefined,
      linesAdded: undefined,
      linesRemoved: undefined,
      diff: undefined,
    });
    expect(toEventDetail('GIT_PUSH_ACCEPTED', { commitCount: Number.NaN }).kind).toBe(
      'push-accepted',
    );
  });

  it('falls back to the generic field list for unknown types, AI_REJECTED included', () => {
    expect(toEventDetail('AI_REJECTED', { reasonCode: 'LIMIT' })).toEqual({
      kind: 'fields',
      fields: [{ key: 'reasonCode', value: 'LIMIT', json: false }],
    });
    expect(toEventDetail('SESSION_STARTED', { state: 'ACTIVE' })).toEqual({
      kind: 'fields',
      fields: [{ key: 'state', value: 'ACTIVE', json: false }],
    });
  });

  it('renders every generic primitive as text and every nested value as compact JSON', () => {
    expect(
      toEventDetail('HEARTBEAT', {
        note: 'alive',
        count: 3,
        ok: true,
        nested: { a: 1 },
        list: [1, 2],
      }),
    ).toEqual({
      kind: 'fields',
      fields: [
        { key: 'note', value: 'alive', json: false },
        { key: 'count', value: '3', json: false },
        { key: 'ok', value: 'true', json: false },
        { key: 'nested', value: '{"a":1}', json: true },
        { key: 'list', value: '[1,2]', json: true },
      ],
    });
  });

  it('never throws for null, arrays, scalars or unknown types', () => {
    expect(() => toEventDetail('SESSION_STARTED', null)).not.toThrow();
    expect(() => toEventDetail('SESSION_STARTED', [1, 2])).not.toThrow();
    expect(() => toEventDetail('SESSION_STARTED', 'text')).not.toThrow();
    expect(() => toEventDetail('FUTURE_UNKNOWN_TYPE', { any: 'thing' })).not.toThrow();
  });

  it('keeps a non-object payload in a single payload field, never dropping it', () => {
    expect(toEventDetail('HEARTBEAT', 'text')).toEqual({
      kind: 'fields',
      fields: [{ key: 'payload', value: 'text', json: false }],
    });
    expect(toEventDetail('HEARTBEAT', [1, 2])).toEqual({
      kind: 'fields',
      fields: [{ key: 'payload', value: '[1,2]', json: true }],
    });
    expect(toEventDetail('HEARTBEAT', null)).toEqual({ kind: 'fields', fields: [] });
  });

  it('reads the events of the preview with their own views', () => {
    expect(
      toEventDetail('EGRESS_BLOCKED', {
        origin: 'PREVIEW',
        destinationHost: 'example.com',
        destinationPort: 443,
        protocol: 'https',
        count: 3,
      }),
    ).toEqual({
      kind: 'egress-blocked',
      origin: 'PREVIEW',
      destinationHost: 'example.com',
      destinationPort: 443,
      protocol: 'https',
      count: 3,
    });
    expect(toEventDetail('DEVTOOLS_OPENED', {}).kind).toBe('devtools');
    expect(toEventDetail('DEVTOOLS_CLOSED', { durationMs: 4000 })).toEqual({
      kind: 'devtools',
      opened: false,
      openedAt: undefined,
      durationMs: 4000,
    });
    expect(
      toEventDetail('BROWSER_CONSOLE_SUMMARY', {
        errorCount: 2,
        warningCount: 1,
        errors: [{ message: 'boom', sourcePath: '/main.js', count: 2 }, 'junk'],
      }),
    ).toEqual({
      kind: 'console-summary',
      errorCount: 2,
      warningCount: 1,
      errors: [
        { message: 'boom', sourcePath: '/main.js', count: 2 },
        { message: undefined, sourcePath: undefined, count: undefined },
      ],
    });
  });

  it('reads the preview window events with the port and how long it stayed open', () => {
    expect(toEventDetail('PREVIEW_WINDOW_OPENED', { port: 4200 })).toEqual({
      kind: 'preview-window',
      opened: true,
      port: 4200,
      openedAt: undefined,
      durationMs: undefined,
    });
    const closed = toEventDetail('PREVIEW_WINDOW_CLOSED', { durationMs: 9000 });
    expect(closed.kind === 'preview-window' && closed.opened).toBe(false);
    expect(closed.kind === 'preview-window' && closed.durationMs).toBe(9000);
  });

  it('reads the console log batch, tolerating a wrong entry and an absent dropped counter', () => {
    const detail = toEventDetail('BROWSER_CONSOLE_LOG', {
      entries: [
        { level: 'error', message: 'boom', count: 3, sourcePath: '/main.js', line: 42 },
        'junk',
      ],
    });
    expect(detail).toEqual({
      kind: 'console-log',
      entries: [
        { level: 'error', message: 'boom', count: 3, sourcePath: '/main.js', line: 42 },
        {
          level: undefined,
          message: undefined,
          count: undefined,
          sourcePath: undefined,
          line: undefined,
        },
      ],
      dropped: 0,
    });
    expect(toEventDetail('BROWSER_CONSOLE_LOG', { entries: [], dropped: 4 })).toEqual({
      kind: 'console-log',
      entries: [],
      dropped: 4,
    });
    expect(toEventDetail('BROWSER_CONSOLE_LOG', null)).toEqual({
      kind: 'console-log',
      entries: [],
      dropped: 0,
    });
  });
});
