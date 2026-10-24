import {
  buildDocument,
  htmlToPlain,
  isHtmlDescription,
  legacyPlainToHtml,
  normalizeDescription,
  safeChallengeUrl,
  sanitizeDescriptionHtml,
  splitDocument,
} from './challenge-html.util';

describe('challenge HTML', () => {
  const kept: [string, string][] = [
    ['<p>hola</p>', '<p>hola</p>'],
    ['<br>', '<br>'],
    ['<strong>x</strong>', '<strong>x</strong>'],
    ['<b>x</b>', '<b>x</b>'],
    ['<em>x</em>', '<em>x</em>'],
    ['<i>x</i>', '<i>x</i>'],
    ['<code>x</code>', '<code>x</code>'],
    ['<pre>x</pre>', '<pre>x</pre>'],
    ['<ul><li>x</li></ul>', '<ul><li>x</li></ul>'],
    ['<ol><li>x</li></ol>', '<ol><li>x</li></ol>'],
    ['<blockquote>x</blockquote>', '<blockquote>x</blockquote>'],
    ['<h2>x</h2>', '<h2>x</h2>'],
    ['<h3>x</h3>', '<h3>x</h3>'],
  ];
  for (const [source, expected] of kept)
    it(`keeps ${source}`, () => expect(sanitizeDescriptionHtml(source)).toBe(expected));
  const removed: [string, string][] = [
    ['<span class="x">hi</span>', 'hi'],
    ['<div style="color:red">hi</div>', 'hi'],
    ['<p onclick="evil()">hi</p>', '<p>hi</p>'],
    ['<h1>hi</h1>', 'hi'],
    ['<script>alert(1)</script>', ''],
    ['<style>body{}</style>', ''],
    ['<iframe src="https://x">x</iframe>', ''],
    ['<img src=x onerror=evil()>', ''],
    ['<svg onload=evil()>x</svg>', ''],
    ['<input value=x>', ''],
  ];
  for (const [source, expected] of removed)
    it(`removes unsafe ${source}`, () => expect(sanitizeDescriptionHtml(source)).toBe(expected));
  it('allows https links and forces isolation', () =>
    expect(sanitizeDescriptionHtml('<a href="https://x.test" onclick="x()">go</a>')).toBe(
      '<a href="https://x.test" rel="noopener noreferrer" target="_blank">go</a>',
    ));
  it('allows mailto links', () =>
    expect(sanitizeDescriptionHtml('<a href="mailto:a@b.test">mail</a>')).toContain(
      'href="mailto:a@b.test"',
    ));
  it('drops javascript links', () =>
    expect(sanitizeDescriptionHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>'));
  it('drops data links', () =>
    expect(sanitizeDescriptionHtml('<a href="data:text/html,x">x</a>')).toBe('<a>x</a>'));
  it('drops http links', () =>
    expect(sanitizeDescriptionHtml('<a href="http://x.test">x</a>')).toBe('<a>x</a>'));
  it('drops relative links', () =>
    expect(sanitizeDescriptionHtml('<a href="/x">x</a>')).toBe('<a>x</a>'));
  it('allows a safe URL', () =>
    expect(safeChallengeUrl(' https://x.test ')).toBe('https://x.test'));
  it('rejects a malformed URL', () => expect(safeChallengeUrl('https://')).toBe(''));
  it('splits the first h1 into plain title and body HTML', () =>
    expect(splitDocument('<h1><b>Mi  título</b></h1><p><em>texto</em></p>')).toEqual({
      title: 'Mi título',
      descriptionHtml: '<p><em>texto</em></p>',
    }));
  it('keeps empty description semantics', () =>
    expect(splitDocument('<h1>Title</h1><p><br></p>').descriptionHtml).toBe(''));
  it('builds an escaped title', () =>
    expect(buildDocument('<script>', '<p>x</p>')).toBe('<h1>&lt;script&gt;</h1><p>x</p>'));
  it('builds an empty body paragraph for editing', () =>
    expect(buildDocument('Title', '')).toBe('<h1>Title</h1><p><br></p>'));
  it('limits the built title to 100 characters', () =>
    expect(splitDocument(buildDocument('x'.repeat(101), '')).title.length).toBe(100));
  it('converts one plain paragraph', () => expect(legacyPlainToHtml('hello')).toBe('<p>hello</p>'));
  it('converts single newlines to breaks', () =>
    expect(legacyPlainToHtml('a\nb')).toBe('<p>a<br>b</p>'));
  it('converts blank lines to paragraphs', () =>
    expect(legacyPlainToHtml('a\n\nb')).toBe('<p>a</p><p>b</p>'));
  it('escapes legacy plain text', () =>
    expect(legacyPlainToHtml('<b>x</b>')).toBe('<p>&lt;b&gt;x&lt;/b&gt;</p>'));
  it('keeps an empty legacy description empty', () => expect(legacyPlainToHtml('  ')).toBe(''));
  it('detects HTML paragraphs', () => expect(isHtmlDescription('<p>x</p>')).toBe(true));
  it('does not mistake plain comparison signs for HTML', () =>
    expect(isHtmlDescription('a < b')).toBe(false));
  it('normalizes legacy plain descriptions', () =>
    expect(normalizeDescription('a\nb')).toBe('<p>a<br>b</p>'));
  it('normalizes stored HTML', () =>
    expect(normalizeDescription('<p onclick="x()">a</p>')).toBe('<p>a</p>'));
  it('extracts plain text with block boundaries', () =>
    expect(htmlToPlain('<p>a</p><p>b<br>c</p>')).toBe('a\nb\nc'));
  it('extracts list items on separate lines', () =>
    expect(htmlToPlain('<ul><li>a</li><li>b</li></ul>')).toBe('a\nb'));
});
