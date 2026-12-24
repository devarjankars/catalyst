const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { chromium } = require('playwright-core');

test('Ctrl/Cmd+S commits pending input once, retains editing focus and respects dialogs', async t => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<input><div contenteditable="true"></div><dialog>Save</dialog>');
  const source = fs.readFileSync(path.join(__dirname, '../lib/builder-save-shortcut.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  await page.addScriptTag({ content: `
    const exports = {};
    ${outputText}
    window.saved = [];
    let draft = '';
    document.addEventListener('blur', e => { draft = e.target.value ?? e.target.textContent; }, true);
    window.addEventListener('keydown', event => {
      exports.handleBuilderSave(event, !!window.blocked, () => {
        exports.commitBuilderField();
        window.saved.push(draft);
      });
      window.prevented = event.defaultPrevented;
    }, true);
    document.querySelector('[contenteditable]').addEventListener('keydown', event => event.stopPropagation());
  ` });
  await page.evaluate(() => exports.handleBuilderSave({ ctrlKey: true }, false, () => { throw Error('unexpected save'); }));
  await page.locator('input').fill('Latest input');
  await page.keyboard.down('Control');
  await page.keyboard.down('s');
  await page.keyboard.down('s');
  await page.keyboard.up('s');
  await page.keyboard.up('Control');
  assert.equal(await page.evaluate(() => window.prevented), true);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'INPUT');
  const editor = page.locator('[contenteditable]');
  await editor.fill('abc');
  await editor.press('End');
  await page.keyboard.type('d');
  await page.keyboard.press('Meta+s');
  await page.keyboard.type('e');
  assert.equal(await editor.textContent(), 'abcde');
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ы', code: 'KeyS', metaKey: true, bubbles: true, cancelable: true,
  })));
  await page.keyboard.press('Control+Shift+s');
  await page.keyboard.press('Control+Alt+s');
  await page.evaluate(() => { window.blocked = true; });
  await page.keyboard.press('Control+s');
  assert.equal(await page.evaluate(() => window.prevented), true);
  await page.evaluate(() => { window.blocked = false; document.querySelector('dialog').showModal(); });
  await page.keyboard.press('Control+s');
  assert.deepEqual(await page.evaluate(() => window.saved), ['Latest input', 'abcd', 'abcde']);
});
