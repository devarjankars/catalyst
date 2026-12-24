const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

test('ZIP reports each missing image once without logging its URL or blocking download', async () => {
  const source = fs.readFileSync(require.resolve('../lib/export-utils.ts'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const api = {};
  const calls = [];
  let downloads = 0;
  const document = {
    body: { appendChild() {}, removeChild() {} },
    createElement: () => ({ click: () => downloads++ }),
  };
  const load = name => name === 'jszip' ? require(name) : { prepareEmailHtml: html => html, cleanHtmlString: html => html };
  const fetch = async url => { calls.push(url); return { ok: false }; };
  new Function('exports', 'require', 'fetch', 'document', 'console', js)(api, load, fetch, document, { warn: assert.fail, error: assert.fail });
  const option = { name: 'A', components: [], sourceHtml: '<img src="https://example.test/missing.png?token=private">'.repeat(2) };
  for (const separate of [true, false]) {
    calls.length = 0;
    assert.equal(await api.exportToZip([option, { ...option, name: 'B' }], 'Draft', '', separate), 1);
    assert.equal(calls.length, 2); // One direct attempt and one proxy fallback.
    assert.equal(await api.exportToZip([{ ...option, sourceHtml: '<p>Text</p>' }]), 0);
  }
  assert.equal(downloads, 4);
});
