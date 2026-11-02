/**
 * Rules of check-error-toasts (AGENTS.md FORBIDDEN #12): a request whose caller handles its failure
 * must carry `skipErrorToast()`, or the person reads the same failure twice (the screen's message
 * and the global toast). Since the interceptor stopped muting `validation`, `access-denied` and
 * `too-many-attempts`, a missed declaration shows for those too.
 *
 * Static and approximate, on purpose: it follows `this.<service>.<method>(...)` calls through the
 * injected services, finds the HTTP request each method sends, and flags a call whose request is
 * not quiet while the caller
 *   - subscribes with an error handler or a `catchError` that shows something (a toast, an error
 *     signal, a message, an emitted failure) or absorbs the failure (`of(...)`, `EMPTY`), or
 *   - keeps a resource whose `error()` or `status()` the class or its template reads.
 * A handler that only resets state (`saving.set(false)`) leaves the toast as the one notice, so it
 * is not flagged. Quiet is recognized from `skipErrorToast`, `SKIP_ERROR_TOAST`, the `quiet`/
 * `silent` options and the helpers that build them, found by what they return, not by name.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

const HTTP_METHODS = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'request',
  'resource',
  'head',
  'getWithHeaders',
  'getBlob',
  'postBlob',
  'postTextStream',
  'download',
  'upload',
]);
const BASE_QUIET = 'skipErrorToast|SkipErrorToast|SKIP_ERROR_TOAST|\\bquiet|QUIET|\\bsilent|Silent';
/** Classes whose methods only forward the options they get: the caller decides. */
const PASS_THROUGH_CLASSES = new Set(['HttpGenericService']);
/** Words that are never a helper name, even when a local of that name builds a quiet context. */
const GENERIC_NAMES = new Set([...HTTP_METHODS, 'options', 'page', 'request', 'WIRE']);
/** Method or getter names that may be a helper (`requestContext()`, `ownErrors()`, `options`). */
const HELPER_MEMBER = /quiet|silent|skip|inline|context|option|idempot|failure|wire|error/i;

/**
 * @param {Map<string, string>} files source text by repo-relative path (`.ts` files of src/app)
 * @param {(path: string) => string | undefined} readTemplate reads a component template by path
 * @param {string} repoRoot where `node_modules/typescript` lives
 * @returns {{ file: string, line: number, caller: string, target: string, kind: string }[]}
 */
export function findDoubleErrors(files, readTemplate, repoRoot) {
  const ts = createRequire(join(repoRoot, 'package.json'))('typescript');
  const sources = new Map();
  for (const [file, text] of files) {
    sources.set(file, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  }
  const textOf = (node, sf) => node.getText(sf);

  // Helpers, found to a fixed point: local ones per file, exported ones for every file.
  const localHelpers = new Map();
  const exportedHelpers = new Set();
  /** Quiet getters and methods, recognized only as `this.<name>` (`this.options`, `this.ownErrors()`). */
  const memberHelpers = new Map();
  const candidates = [];
  for (const [file, sf] of sources) {
    localHelpers.set(file, new Set());
    memberHelpers.set(file, new Set());
    sf.forEachChild(function visit(node) {
      let name = null;
      let body = null;
      const shape = init =>
        ts.isArrowFunction(init) ||
        ts.isFunctionExpression(init) ||
        ts.isObjectLiteralExpression(init) ||
        ts.isNewExpression(init) ||
        ts.isCallExpression(init);
      if (ts.isFunctionDeclaration(node) && node.name && node.body) {
        name = node.name.text;
        body = node.body;
      } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        if (shape(node.initializer)) {
          name = node.name.text;
          body = node.initializer;
        }
      } else if (
        ts.isPropertyDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer &&
        shape(node.initializer)
      ) {
        name = node.name.text;
        body = node.initializer;
      } else if (
        (ts.isMethodDeclaration(node) || ts.isGetAccessor(node)) &&
        ts.isIdentifier(node.name) &&
        node.body &&
        HELPER_MEMBER.test(node.name.text) &&
        !/\b(http|httpService)\.|resource\(/.test(node.body.getText(sf))
      ) {
        name = node.name.text;
        body = node.body;
      }
      const member = ts.isMethodDeclaration(node) || ts.isGetAccessor(node);
      if (name && body && (member || !GENERIC_NAMES.has(name))) {
        const text = body.getText(sf);
        const exported =
          !!node.parent?.parent?.modifiers?.some?.(m => m.kind === ts.SyntaxKind.ExportKeyword) ||
          !!node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
        if (text.length < 400) candidates.push({ file, name, text, exported, member });
      }
      node.forEachChild(visit);
    });
  }
  const quietPattern = file => {
    const names = [...exportedHelpers, ...(localHelpers.get(file) ?? [])];
    const members = [...(memberHelpers.get(file) ?? [])];
    return new RegExp(
      BASE_QUIET +
        (names.length ? `|\\b(${names.join('|')})\\b` : '') +
        (members.length ? `|\\bthis\\.(${members.join('|')})\\b` : ''),
    );
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const helper of candidates) {
      const local = helper.member ? memberHelpers.get(helper.file) : localHelpers.get(helper.file);
      if (local.has(helper.name)) continue;
      if (quietPattern(helper.file).test(helper.text)) {
        local.add(helper.name);
        if (helper.exported) exportedHelpers.add(helper.name);
        changed = true;
      }
    }
  }
  const quietRe = new Map();
  const isQuiet = (file, text) => {
    if (!quietRe.has(file)) quietRe.set(file, quietPattern(file));
    return quietRe.get(file).test(text);
  };
  /** An argument naming a local or field whose declaration is quiet (`const options = {...}`). */
  const quietIdentifier = (file, args) => {
    const source = files.get(file);
    return (args.match(/\b[A-Za-z_]\w*\b/g) ?? []).some(id =>
      new RegExp(
        `\\b(const|let|var|readonly)\\s+${id}\\b[^;]*?(${quietRe.get(file)?.source ?? BASE_QUIET})`,
      ).test(source),
    );
  };

  // Classes, their injected services and members.
  const classes = new Map();
  for (const [file, sf] of sources) {
    sf.forEachChild(function visit(node) {
      if (ts.isClassDeclaration(node) && node.name) {
        const info = { file, sf, node, members: new Map(), injected: new Map() };
        for (const member of node.members) {
          if (
            ts.isPropertyDeclaration(member) &&
            ts.isIdentifier(member.name) &&
            member.initializer &&
            ts.isCallExpression(member.initializer) &&
            ts.isIdentifier(member.initializer.expression) &&
            member.initializer.expression.text === 'inject' &&
            member.initializer.arguments[0]
          ) {
            info.injected.set(member.name.text, textOf(member.initializer.arguments[0], sf));
          }
          if (
            (ts.isMethodDeclaration(member) || ts.isPropertyDeclaration(member)) &&
            ts.isIdentifier(member.name)
          ) {
            const params = ts.isMethodDeclaration(member)
              ? member.parameters.map(p => textOf(p.name, sf))
              : [];
            info.members.set(member.name.text, { node: member, params });
          }
        }
        classes.set(node.name.text, info);
      }
      node.forEachChild(visit);
    });
  }

  const isHttpCall = (call, sf) => {
    const callee = call.expression;
    if (ts.isIdentifier(callee)) return callee.text === 'httpResource';
    if (!ts.isPropertyAccessExpression(callee) || !HTTP_METHODS.has(callee.name.text)) return false;
    return /(^|\.)(http|httpClient|client|httpGeneric)$/i.test(textOf(callee.expression, sf));
  };

  /** 'loud' | 'quiet' | 'param' (the caller decides) | 'none', memoized per Class.member. */
  const memo = new Map();
  const loudness = (className, member, stack = new Set()) => {
    const key = `${className}.${member}`;
    if (memo.has(key)) return memo.get(key);
    if (PASS_THROUGH_CLASSES.has(className)) return 'param';
    if (stack.has(key)) return 'none';
    stack.add(key);
    const cls = classes.get(className);
    const entry = cls?.members.get(member);
    if (!entry) return 'none';
    const { sf, file } = cls;
    let loud = false;
    let quiet = false;
    let param = false;
    const optionParams = entry.params.filter(p =>
      /option|opts|context|quiet|silent|config|own/i.test(p),
    );
    const forwards = args => optionParams.some(p => new RegExp(`\\b${p}\\b`).test(args));
    const judge = (result, args) => {
      if (result === 'quiet') quiet = true;
      else if (result === 'loud') loud = true;
      else if (result === 'param') {
        if (isQuiet(file, args) || quietIdentifier(file, args)) quiet = true;
        else if (forwards(args)) param = true;
        else loud = true;
      }
    };
    const visit = node => {
      if (ts.isCallExpression(node)) {
        const args = node.arguments.map(a => textOf(a, sf)).join(' , ');
        if (isHttpCall(node, sf)) judge('param', args);
        else if (ts.isPropertyAccessExpression(node.expression)) {
          const callee = node.expression;
          if (callee.expression.kind === ts.SyntaxKind.ThisKeyword) {
            judge(loudness(className, callee.name.text, stack), args);
          } else if (
            ts.isPropertyAccessExpression(callee.expression) &&
            callee.expression.expression.kind === ts.SyntaxKind.ThisKeyword
          ) {
            const target = cls.injected.get(callee.expression.name.text);
            if (target && classes.has(target))
              judge(loudness(target, callee.name.text, stack), args);
          }
        }
      }
      node.forEachChild(visit);
    };
    visit(entry.node);
    stack.delete(key);
    // A method with a quiet branch and a loud one, or that forwards its options, lets the caller decide.
    const result =
      (loud && (quiet || param) && optionParams.length) || (!loud && param)
        ? 'param'
        : loud
          ? 'loud'
          : quiet
            ? 'quiet'
            : 'none';
    memo.set(key, result);
    return result;
  };

  const statementOf = node => {
    let current = node;
    while (
      current.parent &&
      !ts.isExpressionStatement(current) &&
      !ts.isPropertyDeclaration(current) &&
      !ts.isVariableStatement(current) &&
      !ts.isReturnStatement(current)
    ) {
      current = current.parent;
    }
    return current;
  };

  const findings = [];
  for (const [className, cls] of classes) {
    const { sf, file } = cls;
    const classText = cls.node.getText(sf);
    const templateMatch = classText.match(/templateUrl:\s*'([^']+)'/);
    const inlineTemplate = classText.match(/template:\s*`([\s\S]*?)`/)?.[1] ?? '';
    const template =
      inlineTemplate +
      (templateMatch ? (readTemplate(join(file, '..', templateMatch[1])) ?? '') : '');
    const visit = node => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        node.expression.expression.expression.kind === ts.SyntaxKind.ThisKeyword
      ) {
        const target = cls.injected.get(node.expression.expression.name.text);
        const method = node.expression.name.text;
        if (target && classes.has(target)) {
          const args = node.arguments.map(a => textOf(a, sf)).join(' , ');
          let result = loudness(target, method);
          if (result === 'param') {
            result =
              isQuiet(file, args) || quietIdentifier(file, args) || /\btrue\b/.test(args)
                ? 'quiet'
                : 'loud';
          }
          if (result === 'loud') {
            const statement = statementOf(node);
            let text = statement.getText(sf);
            // `const save$ = cond ? this.a.x() : this.b.y();` and `call = this.a.x();`, subscribed
            // further down in the same function: follow the local to where it is handled.
            const local = ts.isVariableStatement(statement)
              ? statement.declarationList.declarations[0]?.name.getText(sf)
              : ts.isExpressionStatement(statement) && ts.isBinaryExpression(statement.expression)
                ? statement.expression.left.getText(sf)
                : undefined;
            if (
              local &&
              /^[A-Za-z_$][\w$]*$/.test(local) &&
              !/\.(subscribe|pipe)\s*\(/.test(text)
            ) {
              let body = statement.parent;
              while (body && !ts.isBlock(body)) body = body.parent;
              const after = body
                ? body.getText(sf).slice(statement.getEnd() - body.getStart(sf))
                : '';
              const use = after.match(
                new RegExp(
                  `\\b${local.replace('$', '\\$')}\\s*\\.\\s*(subscribe|pipe)\\s*\\([\\s\\S]{0,1200}`,
                ),
              );
              if (use) text += use[0];
            }
            // Comments say what a handler means, not what it does ("the global toast already told").
            text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
            const handler =
              text.match(/\berror\s*:[\s\S]{0,900}/)?.[0] ??
              text.match(/catchError\s*\([\s\S]{0,900}/)?.[0] ??
              '';
            const rethrowsOnly =
              /catchError/.test(handler) &&
              /throwError/.test(handler) &&
              !/\bof\(|EMPTY/.test(handler);
            let kind = null;
            if (ts.isPropertyDeclaration(statement) && ts.isIdentifier(statement.name)) {
              const read = new RegExp(`\\b${statement.name.text}\\.(error|status)\\(\\)`);
              if (read.test(classText) || read.test(template)) kind = 'resource error shown';
            }
            if (!kind && handler && !rethrowsOnly) {
              if (
                /toast|feedback|notify|\.error\(|[Ee]rror[A-Za-z]*\.set\(|[Mm]essage|[Ff]ail|announce|liveAlert|alert|emit\(|problem|errorKey|[Nn]otice/.test(
                  handler,
                )
              ) {
                kind = 'error shown by the caller';
              } else if (/\bof\(|EMPTY|return null|return undefined/.test(handler)) {
                kind = 'error absorbed by the caller';
              }
            }
            if (kind) {
              const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
              findings.push({ file, line, caller: className, target: `${target}.${method}`, kind });
            }
          }
        }
      }
      node.forEachChild(visit);
    };
    visit(cls.node);
  }
  return findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}
