const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { chromium } = require('playwright-core');

test('Delete removes a selection once and respects editing, modifiers and dialogs', async t => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`
    <input value="abc"><textarea>abc</textarea><select><option>A</option></select>
    <div contenteditable="true">abc</div><div role="textbox" tabindex="0"></div>
    <dialog>Confirm</dialog>
  `);
  const source = fs.readFileSync(path.join(__dirname, '../lib/builder-delete-shortcut.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  await page.addScriptTag({ content: `
    const exports = {};
    ${outputText}
    window.deletions = 0;
    window.addEventListener('keydown', event => exports.handleBuilderDelete(event, () => window.deletions++));
  ` });
  await page.evaluate(() => Object.defineProperty(navigator, 'platform', { value: 'Win32', configurable: true }));
  await page.keyboard.press('Backspace');
  await page.evaluate(() => Object.defineProperty(navigator, 'platform', { value: 'MacIntel' }));
  for (const key of ['Meta+Backspace', 'Alt+Backspace', 'Shift+Delete', 'Control+Delete', 'Alt+Delete', 'Meta+Delete']) {
    await page.keyboard.press(key);
  }
  await page.evaluate(() => {
    for (const opts of [{ isComposing: true }, { cancelable: true }]) {
      const event = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, ...opts });
      if (opts.cancelable) event.preventDefault();
      document.body.dispatchEvent(event);
    }
    document.querySelector('dialog').show();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    document.querySelector('dialog').close();
  });
  for (const field of ['input', 'textarea', 'select', '[contenteditable]', '[role=textbox]']) {
    await page.focus(field);
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Delete');
  }
  assert.equal(await page.inputValue('input'), 'bc');
  assert.equal(await page.evaluate(() => window.deletions), 0);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.down('Backspace');
  await page.keyboard.down('Backspace');
  await page.keyboard.up('Backspace');
  assert.equal(await page.evaluate(() => window.deletions), 1);
  await page.keyboard.down('Delete');
  await page.keyboard.down('Delete');
  await page.keyboard.up('Delete');
  assert.equal(await page.evaluate(() => window.deletions), 2);
});
