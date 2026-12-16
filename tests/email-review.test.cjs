const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const test = require('node:test');

function load(file, bindings = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  new Function('exports', 'require', 'fetch', 'process', outputText)(exports, name => {
    if (name === './verify-html') return load('lib/verify-html.ts');
    if (name === '@/lib/email-review') return review;
    if (name === 'next/server') return { NextResponse: { json: (data, options) => ({ data, status: options?.status ?? 200 }) } };
    return require(name);
  }, bindings.fetch, { env: bindings.env ?? {} });
  return exports;
}

const review = load('lib/email-review.ts');
const { inspectEmailHtml, markDecorativeImage } = review;

test('missing, blank, and generic alt text block export, including Outlook-only images', () => {
  const html = `<table><tr><td><img src="a.png"><img src='b.png' alt=""><img src="c.png" alt="Header Image"><img src="d.png" alt="Company logo"><!--[if mso]><img src="outlook.png"><![endif]--></td></tr></table>`;
  assert.deepEqual(inspectEmailHtml(html).findings.map(f => f.imageSrc), ['a.png', 'b.png', 'c.png', 'outlook.png']);
  let adjusted = html;
  for (const { imageOffset } of inspectEmailHtml(html).findings.reverse()) adjusted = markDecorativeImage(adjusted, imageOffset);
  assert.deepEqual(inspectEmailHtml(adjusted).findings, []);
  assert.match(adjusted, /alt="" data-email-decorative="true"/);
  assert.match(adjusted, /alt="Company logo"/);
});

test('invalid URLs and fragments fail while valid links and existing targets pass', () => {
  const html = `<p id="details">Details</p><a>Missing</a><a href="">Empty</a><a href="#">Placeholder</a><a href="https://">Malformed</a><a href="java&#115;cript:alert(1)">Unsafe</a><a href="#absent">Broken fragment</a><a href="#details">Details</a><a href="https://example.com">Web</a><a href="mailto:person@example.com">Mail</a><a href="tel:+18005551234">Phone</a>`;
  const findings = inspectEmailHtml(html).findings.map(f => f.message);
  assert.equal(findings.filter(message => message.startsWith('Correct the destination')).length, 6);
  assert.ok(findings.some(message => message.includes('unsafe HTML')));
});

test('review detects malformed tables and excludes markup, CSS, URLs, code, and hidden text from copy', () => {
  assert.ok(inspectEmailHtml('<table><tr><td>Incomplete').findings.some(f => f.message.includes('<table>')));
  assert.ok(inspectEmailHtml('<tr><td>Orphan</td></tr>').findings.some(f => f.message.includes('placement')));
  const inspected = inspectEmailHtml('<head><title>Title</title><style>CSS</style></head><p>Visble copy <a href="https://example.com">https://example.com</a></p><p style="display:none">Hidden</p><code>Code</code>');
  assert.equal(inspected.copy, 'Visble copy');
});

function request(options) {
  return new Request('http://localhost/api/review-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ options }),
  });
}

const options = [{ name: 'Option1', text: 'First email' }, { name: 'Option2', text: 'Visble copy' }];
const validFinding = { option: 'Option2', quote: 'Visble', issue: 'Misspelling', correction: 'Visible' };

test('Ollama returns structured suggestions for the selected options without modifying copy', async () => {
  const route = load('app/api/review-email/route.ts', {
    env: { OLLAMA_BASE_URL: 'http://127.0.0.1:11435/', OLLAMA_MODEL: 'test-local' },
    fetch: async (url, init) => {
      assert.equal(url, 'http://127.0.0.1:11435/api/chat');
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'test-local');
      assert.deepEqual(JSON.parse(body.messages[1].content), options);
      return { ok: true, json: async () => ({ done: true, message: { content: JSON.stringify({
        reviewedOptions: ['Option1', 'Option2'], findings: [validFinding],
      }) } }) };
    },
  });
  assert.deepEqual(await route.POST(request(options)), { status: 200, data: { findings: [validFinding] } });
});

test('Ollama failure, invalid JSON, or incomplete multi-option coverage cannot pass review', async () => {
  for (const [fetch, status] of [
    [async () => { throw new Error('offline'); }, 503],
    [async () => ({ ok: true, json: async () => ({ done: true, message: { content: 'bad JSON' } }) }), 502],
    [async () => ({ ok: true, json: async () => ({ done: true, message: { content: '{"reviewedOptions":["Option1"],"findings":[]}' } }) }), 502],
  ]) {
    const route = load('app/api/review-email/route.ts', { fetch });
    const result = await route.POST(request(options));
    assert.equal(result.status, status);
    assert.ok(result.data.error);
  }
});

test('long copy is split into bounded batches and every selected option is submitted', () => {
  const long = 'Repeated word. '.repeat(2000).trim();
  const batches = review.batchCopyReview([{ name: 'Option1', text: long }, options[1]]);
  assert.ok(batches.length > 1);
  assert.ok(batches.every(batch => batch.reduce((size, item) => size + item.text.length, 0) <= review.COPY_REVIEW_LIMIT));
  assert.equal(batches.flat().filter(item => item.name === 'Option1').map(item => item.text).join(' '), long);
  assert.deepEqual(batches.flat().find(item => item.name === 'Option2'), options[1]);
});

test('Ollama configuration, connection, timeout, and HTTP failures give distinct instructions', async () => {
  const cases = [
    [{ OLLAMA_BASE_URL: 'invalid' }, async () => assert.fail('Invalid configuration must not fetch'), 503, /valid HTTP or HTTPS/],
    [{}, async () => { throw new TypeError('fetch failed'); }, 503, /ollama serve/],
    [{}, async () => { throw new DOMException('Timed out', 'TimeoutError'); }, 504, /90 seconds/],
    [{ OLLAMA_MODEL: 'test-local' }, async () => ({ status: 404 }), 503, /ollama pull test-local/],
    [{}, async () => ({ status: 500 }), 502, /HTTP 500/],
  ];
  for (const [env, fetch, status, message] of cases) {
    const result = await load('app/api/review-email/route.ts', { env, fetch }).POST(request(options));
    assert.equal(result.status, status);
    assert.match(result.data.error, message);
  }
});
