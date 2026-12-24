const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { createRequire } = require('node:module');
const { PDFDocument } = require('pdf-lib');

function loadTypeScript(filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const exports = {};
  const requireFromModule = createRequire(filename);
  function load(name) {
    // Next.js resolves the server-only marker when compiling the server bundle.
    if (name === 'server-only') return {};
    if (name.startsWith('@/')) {
      const source = path.resolve(__dirname, '..', name.slice(2) + '.ts');
      return loadTypeScript(fs.existsSync(source) ? source : source + 'x');
    }
    if (name.startsWith('.')) return loadTypeScript(path.resolve(path.dirname(filename), name + '.ts'));
    return requireFromModule(name);
  }
  new Function('exports', 'require', outputText)(exports, load);
  return exports;
}

const loadLib = name => loadTypeScript(path.join(__dirname, '../lib', name + '.ts'));

test('Variable Copy PDF layout puts the project name above its section heading', () => {
  const exports = loadLib('vsb-pdf-export');
  const html = exports.buildVariableCopyHtml([], 'Test');

  assert.match(html, /font-size:13px;color:#006937;font-weight:bold;margin:0 0 16px;">Test<\/div>/);
  assert.match(html, /font-size:12px;font-weight:bold;margin:0 0 18px;color:#FF66CC;">Variable Copy<\/div>/);
  assert.doesNotMatch(html, /1\. Variable Copy|VSB Component Section|border-bottom:2px solid #006937/);
});

test('Chromium PDF export measures a tall email and merges desktop options and copy pages', async () => {
  const { buildVariableCopyHtml, buildAltNameHtml } = loadLib('vsb-pdf-export');
  const { generateVsbPdfBuffer } = loadLib('vsb-pdf-chromium');
  const panel = (label, height) => `<div style="height:${height}px;background:#ff0000">${label}</div>`;
  const buffer = await generateVsbPdfBuffer([
    { html: panel('Tall email body', 2400), width: 600 },
    { columns: ['Option one', 'Option two', 'Option three'].map(label => ({ html: panel(label, 400), width: 600 })), gap: 20, pageWidth: 1900 },
    { html: buildVariableCopyHtml([], 'Test'), width: 600, mode: 'text' },
    { html: buildAltNameHtml([], 'Test'), width: 600, mode: 'text' },
  ]);
  const pdf = await PDFDocument.load(buffer);
  const pages = pdf.getPages();
  assert.equal(pages.length, 4);
  assert.ok(pages[0].getHeight() >= 2400 * 0.75);
  assert.ok(pages[1].getHeight() >= 400 * 0.75);
  for (const [index, expected] of [600, 1900, 600, 600].entries()) {
    assert.ok(Math.abs(pages[index].getWidth() - expected * 0.75) <= 1, `page ${index + 1} width`);
  }
});

test('ELZONRIS ISI retains green links and 14px body leading through email preparation', () => {
  const { renderElzonrisIsi } = loadLib('elzonris-isi-spacing');
  const { prepareEmailHtml } = loadLib('email-dark-mode');
  const isi = `<td style="font-size:12px;line-height:16px">
    <a href="http://pi.elzonris.com/" style="color:var(--elzonris-isi-linkColor, #009877);line-height:18px">Prescribing Information</a>
    <a href="https://www.fda.gov/medwatch" style="text-decoration:underline">MedWatch</a>
    <a href="/custom" style="color:#f15623">Custom</a>
  </td>`;
  const html = prepareEmailHtml(renderElzonrisIsi(isi));
  assert.match(html, /font-size:12px;line-height:14px/);
  assert.doesNotMatch(html, /line-height:18px/);
  const links = html.match(/<a\b[^>]*>/g);
  assert.equal(links.length, 3);
  assert.match(links[0], /color:#009877 !important/);
  assert.match(links[1], /color:#009877 !important/);
  assert.match(links[2], /color:#f15623 !important/);
  assert.match(renderElzonrisIsi('<a href="/">PI</a>', { linkColor: '#123456' }), /color:#123456/);
});

test('Basic text fields use brand defaults without changing other brands or image blocks', () => {
  const { getBasicTextDefaults } = loadLib('email-text-style');
  for (const type of ['text', 'bullet-list', 'custom-text', 'raw-html']) {
    assert.deepEqual(getBasicTextDefaults('elzonris', type), { fontSize: '12px', lineHeight: '14px' });
    assert.deepEqual(getBasicTextDefaults('orserdu', type), { fontSize: '14px', lineHeight: '16px' });
    assert.equal(getBasicTextDefaults('geron', type), undefined);
  }
  assert.equal(getBasicTextDefaults('elzonris', 'image'), undefined);
});

test('VSB keeps Primary Green whether the editor adds the link before or after coloring', () => {
  const { prepareEmailHtml } = loadLib('email-dark-mode');
  const html = prepareEmailHtml(`
    <span style="color:rgb(0, 152, 119)"><a href="/one" style="color:inherit" data-email-edited-link="true">One</a></span>
    <a href="/two" style="color:#0563c1"><strong><span style="color:#009877">Two</span></strong></a>
    <a href="/three" style="color:inherit">Three</a>`);
  const links = html.match(/<a href[^>]*>.*?<\/a>/g);
  for (const link of links.slice(0, 2)) {
    assert.match(link, /color:#009877 !important/);
    assert.doesNotMatch(link, /#0563c1/);
  }
  assert.match(links[2], /color:#0563c1 !important/);
});

test('VSB uses the visible MedWatch text color inside older link formatting', () => {
  const { prepareEmailHtml, removeEmailDarkModeStyles } = loadLib('email-dark-mode');
  const link = '<a href="https://www.fda.gov/medwatch" style="color:inherit;text-decoration:underline">' +
    '<span style="color:#0563c1"><b><span style="color:rgb(0, 152, 119)">www.fda.gov/medwatch</span></b></span></a>';
  const preview = removeEmailDarkModeStyles(prepareEmailHtml(link));
  assert.match(preview, /href="https:\/\/www.fda.gov\/medwatch"/);
  assert.match(preview, /-webkit-text-fill-color:#009877 !important/);
  assert.doesNotMatch(preview, /#0563c1/i);
  const mixed = '<a href="/mixed"><span style="color:#009877">Green</span><span style="color:#f15623">Orange</span></a>';
  assert.ok(prepareEmailHtml(mixed).includes(mixed));
});

test('ELZONRIS Highlight Box starts blank and retains selected colors in email and VSB', () => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { generateEmailHTML } = loadLib('email-generator');
  const { type, category, defaultProps } = componentTypes.find(c => c.type === 'elzonris-highlight-box');
  assert.equal(category, 'elzonris');
  assert.equal(defaultProps.boxText, '');
  assert.equal(defaultProps.boxFontSize, '12px');
  assert.equal(defaultProps.boxLineHeight, '14px');
  const linked = generateEmailHTML([{ type, ...defaultProps, boxText: '<a href="/info" style="color:inherit">Info</a>' }]);
  assert.match(linked, /<a href="\/info" style="color:#000000 !important/);
  const box = { type, ...defaultProps, boxBgColor: '#183559', boxTextColor: '#f15623',
    boxText: 'Headline <span style="color:#009877">Green</span>' };
  for (const mode of [undefined, 'desktop', 'mobile']) {
    const html = generateEmailHTML([box], '', mode);
    assert.match(html, /bgcolor="#183559"/);
    assert.match(html, /linear-gradient\(#183559,#183559\)/);
    assert.match(html, /mso-style-textfill-fill-color:#f15623/);
    assert.match(html, /-webkit-text-fill-color:#009877 !important/);
    assert.doesNotMatch(html, /Connect virtually with an expert/);
  }
});

test('Variable Copy supports per-section prefixes and numbers only', () => {
  const { buildVariableCopyHtml } = loadLib('vsb-pdf-export');
  const section = { structure: 'normal', heading: 'Copy', options: ['First', '', 'Second'] };
  const html = buildVariableCopyHtml([
    section,
    { ...section, listText: 'CLOSING' },
    { ...section, listText: '  Visit & <Learn>  ' },
    { ...section, listText: '' },
    { ...section, heading: 'Header Image', options: ['/a.png', '/b.png'], listText: 'Banner' },
  ], 'Project');
  for (const label of ['Option', 'CLOSING', 'Visit &amp; &lt;Learn&gt;', '', 'Banner']) {
    for (const n of [1, 2]) {
      assert.ok(html.includes(`>${label ? label + ' ' : ''}${n}:</span>`), label + n);
    }
  }
  assert.doesNotMatch(html, /<Learn>|Option 3:/);
});

test('SFMC removes only Title and Closing while RTE and third-party layouts stay distinct', () => {
  const { getVaribleCopyTemplate } = loadTypeScript(path.resolve(__dirname, '../types/variableSectionTemplate.ts'));
  assert.deepEqual(getVaribleCopyTemplate('sfmc').map(s => s.heading), [
    '[Variable Subject Line]', '[Variable Preheader]', '[Variable Friendly from and from email address]', '[Variable Header Image]',
  ]);
  for (const label of ['TITLE', 'CLOSING']) {
    assert.ok(getVaribleCopyTemplate('rte').some(s => s.listText === label));
  }
  assert.ok(getVaribleCopyTemplate('tpe').some(s => s.structure === 'third-party-placeholder'));
});

test('ELZONRIS third-party starter is editable without mutating other templates', () => {
  const { withElzonrisThirdParty } = loadLib('elzonris-third-party');
  const original = [{ id: 'saved', category: 'tpe', brand: 'elzonris', isUserCreated: true }];
  const result = withElzonrisThirdParty(original);
  assert.equal(original.length, 1);
  assert.equal(result[0], original[0]);
  assert.equal(withElzonrisThirdParty(result).length, 2);
  const template = result[1];
  assert.equal(template.brand, 'elzonris');
  assert.equal(template.category, 'tpe');
  const body = template.components.find(c => c.type === 'text');
  assert.deepEqual([body.content, body.fontSize, body.lineHeight], ['', '12px', '14px']);
  assert.ok(template.components.some(c => c.type === 'elzonris-isi'));
  const footer = template.components.find(c => c.links);
  footer.links[0].text = 'Edited';
  assert.notEqual(withElzonrisThirdParty([])[0].components.find(c => c.links).links[0].text, 'Edited');
});

test('Explicit padding and Primary Grey persist in nested desktop and mobile copy', () => {
  const { generateComponentHTML } = loadLib('email-generator');
  const { ELZONRIS_TEXT_COLOR_PRESETS } = loadLib('email-text-style');
  const color = ELZONRIS_TEXT_COLOR_PRESETS.find(p => p.name === 'Primary Grey').hex;
  assert.equal(color, '#646464');
  for (const mode of [undefined, 'desktop', 'mobile']) {
    for (const padding of ['0px 12px 7px 0px', '15px 16px 15px 16px', '0px 0px 0px 0px']) {
      const html = generateComponentHTML({ type: 'text', content: 'Sample', padding, paddingEdited: true, color }, mode, true);
      assert.ok(html.includes('padding: ' + padding));
      assert.ok(html.includes(color));
    }
    const report = generateComponentHTML({ type: 'orserdu-report-links', linkItems: [{ linkText: 'Report' }],
      padding: '2px 4px 0px 8px', paddingBottom: '0' }, mode);
    assert.ok(report.includes('padding:2px 4px 0px 8px'));
    assert.ok(!report.includes('height="15"'));
  }
});

test('Variable Copy body ink is independent of the title and heading in exported HTML', () => {
  const { buildVariableCopyHtml } = loadLib('vsb-pdf-export');
  const html = buildVariableCopyHtml([
    { structure: 'normal', heading: 'Subject', options: ['One', 'Two'] },
    { structure: 'table', heading: 'From', options: [{friendlyNames: ['A'], fromEmail: 'a@example.com'}] },
    { structure: 'third-party-placeholder', options: ['Partner'] },
  ], 'Test', '#112233', '#445566', '#009877');
  assert.ok(html.includes('color:#112233;">Subject'));
  assert.ok(html.includes('color:#445566;font-weight:bold;margin:0 0 16px;">Test'));
  assert.equal(html.match(/color:#009877/g).length, 4);
});

test('ELZONRIS Chevron Divider preserves padding and fits the email width', () => {
  const { generateComponentHTML } = loadLib('email-generator');
  const divider = { type: 'chevron-divider', width: '100%', maxWidth: '600px' };
  for (const mode of [undefined, 'desktop', 'mobile']) {
    for (const [padding, width] of [[undefined, 600], ['0px', 600], ['8px 20px', 560], ['7px 13px 19px 31px', 556]]) {
      const html = generateComponentHTML({ ...divider, padding }, mode);
      assert.ok(html.includes('padding:' + (padding || '0') + ';'));
      assert.match(html, /<img src="[^"]*\/chevron.png"/);
      assert.ok(html.includes('width="' + width + '"'));
      assert.ok(html.includes('width:100%;max-width:600px;height:auto'));
    }
  }
  const mobile = generateComponentHTML({ ...divider, displayType: 'mobile-only', padding: '5px' });
  const cell = mobile.match(/<td[^>]*>/)[0];
  assert.equal(cell.match(/style=/g).length, 1);
  assert.match(cell, /mbl-show-cell.*mso-hide: all;.*padding:5px;/s);
});

test('Variable Copy retains surrounding colors through edits, reset and deletion', () => {
  const { replaceColors, editColors, colorParts, removeColorField } = loadLib('variable-colors');
  const green = '#009877';
  const original = replaceColors([], 0, 5, 5, green);
  const changed = replaceColors(original, 1, 4, 3, '#112233');
  assert.deepEqual(colorParts('Hello!', changed).map(p => p.color), [green, '#112233', green, undefined]);
  const reset = replaceColors(changed, 1, 4, 3);
  const shifted = editColors(reset, 'Hello!', 'Say Hello!', 4);
  assert.deepEqual(colorParts('Say Hello!', shifted).filter(p => p.color).map(p => p.text), ['H', 'o']);
  assert.deepEqual(removeColorField({ 0: original, 1: shifted, email: original }, 0), { 0: shifted, email: original });
});

test('Variable Copy exports only selected words in color after a saved data round trip', () => {
  const { buildVariableCopyHtml } = loadLib('vsb-pdf-export');
  const ranges = [{ start: 1, end: 4, color: '#009877' }];
  const data = [
    { structure: 'normal', heading: 'Subject', options: ['', 'Ared & <B>', 'Ared'], textColors: { 1: ranges } },
    { structure: 'normal', heading: 'Preheader', options: ['Ared'], textColors: { 0: ranges } },
    { structure: 'third-party-placeholder', options: ['Ared'], textColors: { 0: ranges } },
    { structure: 'table', options: [{ friendlyNames: ['Ared'], fromEmail: 'Ared@example.org', textColors: { 0: ranges, email: ranges } }] },
  ];
  const html = buildVariableCopyHtml(JSON.parse(JSON.stringify(data)), 'Test', undefined, undefined, '#123456');
  assert.equal(html.split('A<span style="color:#009877">red</span>').length - 1, 5);
  assert.ok(html.includes('</span> &amp; &lt;B&gt;'));
  assert.ok(html.includes('Option 2:</span>Ared'));
});

test('Image + Text leaves the email background visible unless a fill is chosen', async t => {
  const { generateComponentHTML, generateEmailHTML } = loadLib('email-generator');
  const component = { type: 'elzonris-image-text-block', imageTextText1: 'ELZONRIS therapy',
    color: '#009877', imageTextImageWidth: 20, imageTextImageAlt: 'Shield',
    imageTextImageSrc: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' };
  for (const type of [component.type, 'orserdu-image-text-block']) {
    for (const mode of [undefined, 'desktop', 'mobile']) {
      for (const backgroundColor of [undefined, '', 'transparent']) {
        const html = generateComponentHTML({ ...component, type, backgroundColor }, mode);
        assert.doesNotMatch(html, /bgcolor=|background(?:-color|-image)?:|darkmode|orserdu-adaptive-background/i);
      }
      const filled = generateComponentHTML({ ...component, type, backgroundColor: '#123456' }, mode);
      assert.match(filled, /bgcolor="#123456"/);
      assert.match(filled, /linear-gradient\(#123456,#123456\)/);
    }
  }
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const width of [375, 600]) {
    await page.setViewportSize({ width, height: 500 });
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await page.setContent(generateEmailHTML([component]));
      const fills = await page.locator('img[alt="Shield"]').evaluate(img => {
        const paints = [];
        for (let el = img.parentElement; el && !el.matches('.email-container'); el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none') paints.push(el.outerHTML.slice(0, 120));
        }
        return paints;
      });
      assert.deepEqual(fills, []);
    }
  }
});

test('ELZONRIS Highlight Box recovers each fill after simulated mail client recoloring', async t => {
  const { generateEmailHTML } = loadLib('email-generator');
  const { prepareEmailHtml } = loadLib('email-dark-mode');
  const html = prepareEmailHtml(generateEmailHTML(['#009877', '#183559'].map(boxBgColor => ({
    type: 'elzonris-highlight-box', boxBgColor, boxTextColor: '#ffffff', boxText: 'Headline',
  }))));
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(html);
  const boxes = page.locator('[class*="elzonris-fill-"]');
  const colors = () => boxes.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundColor));
  const expected = ['rgb(0, 152, 119)', 'rgb(0, 152, 119)', 'rgb(24, 53, 89)', 'rgb(24, 53, 89)'];
  assert.deepEqual(await colors(), expected);
  await boxes.evaluateAll(nodes => nodes.forEach(node => {
    node.style.background = '#005840';
    node.setAttribute('bgcolor', '#005840');
  }));
  assert.notDeepEqual(await colors(), expected);
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.deepEqual(await colors(), expected);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => document.body.setAttribute('data-ogsc', ''));
  assert.deepEqual(await colors(), expected);
  await page.evaluate(() => document.body.removeAttribute('data-ogsc'));
  await boxes.evaluateAll(nodes => nodes.forEach(node => node.setAttribute('data-ogsb', '')));
  assert.deepEqual(await colors(), expected);
});

test('Image + Text keeps colored bullets, rich text and alignment in email and VSB', async t => {
  const { generateEmailHTML, generateComponentHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const type of ['elzonris-image-text-block', 'orserdu-image-text-block']) {
    const { defaultProps } = componentTypes.find(c => c.type === type);
    const component = { ...defaultProps, type, markerColor: '#f15623',
      imageTextImageSrc: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
      imageTextText1: '<b>Bold</b> <i>Italic</i> <span style="color:#9845fe">Custom</span><sup>1</sup>',
      imageTextAdditionalItems: ['H<sub>2</sub>O with enough text for a wrapped line on small screens.'],
      imageTextImagePosition: type.startsWith('elzonris') ? 'left' : 'right',
      fontSize: '12px', lineHeight: '16px', paragraphSpacingPx: 6 };
    const plain = generateComponentHTML({ ...component, imageTextBullets: false });
    assert.doesNotMatch(plain, /&bull;/);
    assert.match(plain, /wrapped line/);
    for (const [width, mode] of [[320, undefined], [600, undefined], [375, 'mobile'], [600, 'desktop']]) {
      await page.setViewportSize({ width, height: 800 });
      for (const align of ['top', 'middle', 'bottom']) {
        await page.emulateMedia({ colorScheme: align === 'middle' ? 'dark' : 'light' });
        const html = generateEmailHTML([{ ...component, imageTextVerticalAlign: align }], '', mode);
        await page.setContent(html);
        const pic = page.locator('img').first();
        const markers = page.locator('font[color="#f15623"]');
        assert.deepEqual(await markers.allTextContents(), ['•', '•']);
        assert.equal(await markers.first().evaluate(el => getComputedStyle(el).color), 'rgb(241, 86, 35)');
        assert.equal(await page.locator('sup').textContent(), '1');
        assert.equal(await page.locator('sub').textContent(), '2');
        assert.equal(await page.locator('b').first().textContent(), 'Bold');
        assert.equal(await page.locator('i').first().textContent(), 'Italic');
        assert.equal(await page.locator('font[color="#9845fe"]').textContent(), 'Custom');
        assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
        const [image, list] = await Promise.all([pic.boundingBox(), markers.first().locator('xpath=ancestor::table[1]').boundingBox()]);
        const edge = rect => rect.y + rect.height * ({ top: 0, middle: 0.5, bottom: 1 })[align];
        assert.ok(Math.abs(edge(image) - edge(list)) < 2, JSON.stringify({ width, mode, align, image, list }));
        assert.equal(image.x < list.x, component.imageTextImagePosition === 'left');
      }
    }
  }
});

test('Variable Copy italics survive edits, partial reset, saving and PDF rendering', () => {
  const { editItalics, toggleItalics, headingParts } = loadLib('heading-italics');
  const { buildVariableCopyHtml } = loadLib('vsb-pdf-export');
  const original = 'One Two Three';
  const selected = toggleItalics(original, [], 4, 7);
  const edited = 'Intro One Two Three';
  const shifted = editItalics(original, edited, selected, 6);
  assert.deepEqual(shifted, [{ start: 10, end: 13 }]);
  assert.deepEqual(toggleItalics(edited, shifted, 10, 13), []);
  assert.deepEqual(headingParts(original, toggleItalics(original, selected, 5, 6))
    .filter(part => part.italic).map(part => part.text), ['T', 'o']);
  const sections = ['normal', 'table', 'third-party-placeholder'].map(structure => ({
    heading: original, headingItalics: selected, structure, options: structure === 'table' ? [] : ['Copy'],
  }));
  const html = buildVariableCopyHtml(JSON.parse(JSON.stringify(sections)), edited + ' <tag>', undefined, undefined, undefined, shifted);
  assert.equal(html.split('One <i style="font-style:italic">Two</i> Three').length - 1, 4);
  assert.ok(html.includes('Three &lt;tag&gt;'));
  assert.ok(!html.includes('<tag>'));
});

test('ORSERDU Report Links can remove the final gap without squeezing rows', async t => {
  const { generateComponentHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'orserdu-report-links');
  assert.equal(defaultProps.paddingBottom, '0');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const [width, mode] of [[320, undefined], [375, 'mobile'], [600, 'desktop']]) {
    await page.setViewportSize({ width, height: 700 });
    let baseline;
    for (const [paddingBottom, top, bottom] of [['15', 0, 0], ['0', 0, 0], ['', 12, 0], [undefined, 0, 18], ['5', 13, 24]]) {
      const padding = top || bottom ? `${top}px 15px ${bottom}px 20px` : undefined;
      const html = generateComponentHTML({ ...defaultProps, type, padding, paddingBottom }, mode);
      await page.setContent('<!doctype html><body style="margin:0">' + html + '<div id="next">Next</div>');
      const layout = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('td > div')].map(el => el.getBoundingClientRect());
        return {
          above: rows[0].top,
          content: rows.map(row => [row.top - rows[0].top, row.width, row.height]),
          gaps: rows.slice(1).map((row, i) => row.top - rows[i].bottom),
          below: document.querySelector('#next').getBoundingClientRect().top - rows.at(-1).bottom,
        };
      });
      baseline ??= layout.content;
      assert.deepEqual(layout.content, baseline);
      assert.deepEqual(layout.gaps, [10, 10]);
      assert.equal(layout.above, top);
      assert.equal(layout.below, bottom + Number(paddingBottom || 0));
    }
  }
});

function savedTable() {
  return {
    ...loadLib('elzonris-table').DEFAULT_ELZONRIS_TABLE,
    headers: ["AE", "Total (N=89), No. (%)"],
    rows: [
      { cells: ["AE leading to discontinuations", "6 (7)"], bold: true },
      { cells: ["AE leading to dose interruption", "61 (69)"], bold: true },
      { cells: ["Weight increased", "24 (27)"] },
      { cells: ["AST increased", "17 (19)"] },
      { cells: ["ALT increased", "15 (17)"] },
      { cells: ["Hypoalbuminemia", "14 (16)"] },
      { cells: ["AEs of any grade that occurred in at least 20% of patients", ""], bold: true, section: true },
      { cells: ["ALT increased", "57 (64)"] },
      { cells: ["AST increased", "53 (60)"] },
      { cells: ["Hypoalbuminemia", "45 (51)"] },
      { cells: ["Fatigue", "39 (44)"] },
      { cells: ["Pyrexia", "39 (44)"] },
      { cells: ["Thrombocytopenia", "38 (43)"] },
      { cells: ["Nausea", "37 (42)"] },
      { cells: ["Edema peripheral", "37 (42)"] },
      { cells: ["Weight increased", "31 (35)"] },
      { cells: ["Hyperglycemia", "27 (30)"] },
      { cells: ["Chills", "24 (27)"] },
      { cells: ["Headache", "22 (25)"] },
      { cells: ["Constipation", "22 (25)"] },
      { cells: ["Anemia", "21 (24)"] },
      { cells: ["Hypotension", "21 (24)"] },
      { cells: ["CLS", "19 (21)"] },
      { cells: ["Hypokalemia", "18 (20)"] },
      { cells: ["Hypocalcemia", "18 (20)"] },
      { cells: ["At least one grade ≥\u00a03 TEAE", "75 (84)"], bold: true },
      { cells: ["Thrombocytopenia", "29 (33)"] },
      { cells: ["ALT increased", "28 (32)"] },
      { cells: ["AST increased", "27 (30)"] },
    ],
  };
}

test('ELZONRIS Table starts blank with two columns and one body row', () => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { defaultProps } = componentTypes.find(c => c.type === 'elzonris-table');
  assert.deepEqual(defaultProps.elzonrisTable.headers, ['', '']);
  assert.deepEqual(defaultProps.elzonrisTable.rows, [{ cells: ['', ''] }]);
});

test('ELZONRIS AE Data Table preserves source rows and keeps edited columns aligned', async t => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, category, defaultProps } = componentTypes.find(c => c.type === 'elzonris-table');
  const { renderElzonrisTable, changeTableColumn } = loadLib('elzonris-table');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  assert.equal(category, 'elzonris');
  const source = savedTable();
  assert.deepEqual(source.headers, ['AE', 'Total (N=89), No. (%)']);
  assert.equal(source.rows.length, 29);
  assert.equal(source.rows[6].section, true);
  assert.deepEqual(source.rows[25].cells, ['At least one grade ≥\u00a03 TEAE', '75 (84)']);
  assert.deepEqual(source.rows.at(-1).cells, ['AST increased', '27 (30)']);
  let table = source;
  for (let n = 1; n <= 3; n++) {
    table = changeTableColumn(table);
    table.headers[n + 1] = 'Group ' + n;
    table.rows[0].cells[n + 1] = 'Value ' + n;
  }
  assert.equal(source.rows[0].cells.length, 2);
  const removed = changeTableColumn(table, 2);
  assert.deepEqual(removed.rows[0].cells.slice(1), ['6 (7)', 'Value 2', 'Value 3']);
  assert.ok(removed.rows.every(row => row.cells.length === removed.headers.length));
  table.rows.push({ cells: ['LongLabel'.repeat(10), '<b>Literal</b>', '1', '2', '3'] });
  const edited = { ...table, stripe: '#143355', text: '#ffee99', border: '#ab1234' };
  const component = { ...defaultProps, type, elzonrisTable: JSON.parse(JSON.stringify(edited)) };
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const [width, mode] of [[320, undefined], [390, undefined], [600, 'desktop'], [375, 'mobile'], [600, 'canvas']]) {
    await page.setViewportSize({ width, height: 800 });
    const html = mode === 'canvas' ? renderElzonrisTable(component) : cleanHtmlString(generateEmailHTML([component], '', mode));
    assert.ok(!html.includes('<b>Literal</b>'));
    if (mode !== 'canvas') {
      assert.match(html, /<!--\[if mso\]><table role="presentation" width="500"/);
      assert.ok(Buffer.byteLength(html) < 95 * 1024);
      assert.match(html, /linear-gradient\(#143355,#143355\)/);
    }
    await page.setContent(html);
    assert.equal(await page.locator('thead').count(), 2);
    assert.equal(await page.locator('th[scope=row]').count(), 60);
    assert.equal(await page.locator('thead').last().locator('th').last().textContent(), 'Group 3');
    assert.equal(await page.locator('th[scope=row] + td').first().textContent(), '6 (7)');
    assert.equal(await page.locator('th[scope=row] + td').last().textContent(), '3');
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      const result = await page.locator('th[scope=row]').first().evaluate(el => {
        const css = getComputedStyle(el);
        return [css.backgroundColor, css.color, css.borderBottomColor, document.body.scrollWidth <= innerWidth,
          [...document.querySelectorAll('th,th + td')].every(cell => cell.scrollWidth <= cell.clientWidth + 1)];
      });
      assert.deepEqual(result, ['rgb(20, 51, 85)', 'rgb(255, 238, 153)', 'rgb(171, 18, 52)', true, true]);
    }
  }
});

test('ORSERDU Highlight Box respects cleared, zero and custom gaps in preview and VSB', async t => {
  const { generateComponentHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'orserdu-highlight-box');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const legacy = { padding: '0 20px 10px 20px' };
  for (const [width, mode] of [[320, undefined], [375, 'mobile'], [600, 'desktop']]) {
    await page.setViewportSize({ width, height: 700 });
    let height;
    for (const [changes, expected] of [
      [{}, 20], [{ spacingAfterBox: '0' }, 0], [{ ...legacy, spacingAfterBox: '' }, 0],
      [{ ...legacy, spacingAfterBox: '0' }, 0], [{ spacingAfterBox: '7' }, 7],
      [{ ...legacy, paddingEdited: true, spacingAfterBox: '0' }, 10],
      [{ outerPadding: '0 20px 6px 20px', spacingAfterBox: '3' }, 9],
    ]) {
      const html = generateComponentHTML({ type, ...defaultProps, ...changes }, mode);
      await page.setContent('<!doctype html><body style="margin:0">' + html + '<div id="next">Next</div>');
      const box = await page.locator('.orserdu-highlight-copy').boundingBox();
      const next = await page.locator('#next').boundingBox();
      height ??= box.height;
      assert.equal(box.height, height);
      assert.equal(next.y - box.y - box.height, expected);
    }
  }
});

test('Table range edits preserve styles through export, clearing and column removal', () => {
  const source = savedTable();
  const { editCells, changeTableColumn, renderElzonrisTable } = loadLib('elzonris-table');
  const a = { r: 1, c: 1 }, b = { r: 0, c: 1 };
  const styled = editCells(source, a, b, { bold: true, italic: true, ink: '#012345', fill: '#ffffff', align: 'right' });
  const edited = editCells(styled, a, a, '<edited>');
  const component = { type: 'elzonris-table', elzonrisTable: edited };
  for (const html of [renderElzonrisTable(component), loadLib('email-generator').generateEmailHTML([component], '', 'desktop')]) {
    assert.match(html, /ae-ffffff-012345[^>]*font-weight:700;text-align:right;font-style:italic;[^>]*>&lt;edited&gt;/);
    assert.doesNotMatch(html, /data-cell=/);
  }
  const cleared = changeTableColumn(editCells(edited, a, b, ''), 0);
  assert.equal(cleared.headerStyles[0].bold, true);
  assert.equal(cleared.rows[0].styles[0].italic, true);
  assert.deepEqual(cleared.rows[0].cells, ['']);
  assert.equal(cleared.rows[1].cells[0], source.rows[1].cells[1]);
  const reset = editCells(edited, a, a, null);
  assert.equal(reset.rows[0].styles[1], undefined);
  assert.equal(reset.rows[0].cells[1], '<edited>');
  assert.equal(source.rows[0].cells[1], '6 (7)');
});

test('ELZONRIS word formatting overlaps, follows edits and survives saved email export', () => {
  const table = savedTable();
  const { editCells, formatRuns, renderElzonrisTable } = loadLib('elzonris-table');
  const pos = { r: 3, c: 0 };
  const bold = formatRuns([], 0, 16, { bold: true });
  const runs = formatRuns(bold, 7, 16, { italic: true, ink: '#123456', fill: '#abcdef' });
  const styled = editCells(table, pos, pos, { runs });
  const edited = editCells(styled, pos, pos, 'New <Weight increased');
  const component = { type: 'elzonris-table', elzonrisTable: JSON.parse(JSON.stringify(edited)) };
  for (const html of [renderElzonrisTable(component), loadLib('email-generator').generateEmailHTML([component], '', 'desktop')]) {
    assert.match(html, /New &lt;<span style="font-weight:700;">Weight <\/span><span style="color:#123456[^"]*background-color:#abcdef[^"]*font-weight:700;font-style:italic;">increased<\/span>/);
  }
  assert.deepEqual(formatRuns(runs, 7, 16, null), [{ start: 0, end: 7, bold: true }]);
  assert.deepEqual(editCells(edited, pos, pos, '').rows[2].styles[0].runs, []);
  assert.equal(editCells(styled, pos, pos, { bold: false }).rows[2].styles[0].runs[1].italic, true);
});

const savedCharts = [
  { src: "/elzonris-rate-54.png", alt: "54%", title: "CR/CRc rate*",
    bullets: ["88% (other cohorts, n=16)", "72% (all cohorts, n=29†)", "Primary endpoint in pivotal cohort"] },
  { src: "/elzonris-rate-77.png", alt: "77%", title: "ORR",
    bullets: ["100% (other cohorts, n=16)", "90% (all cohorts, n=29†)", "Secondary endpoint"] },
  { src: "/elzonris-rate-46.png", alt: "46%", title: "of patients bridged to SCT",
    bullets: ["44% (other cohorts, n=16)", "45% (all cohorts, n=29†)", "Secondary endpoint"] },
];

test('Results Charts keeps chart order, wrapped bullet alignment and colors across canvas, VSB and email', async t => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'elzonris-results');
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type, ...defaultProps, results: structuredClone(savedCharts), resultBulletColor: '#dd3311', color: '#123456', resultHeadingColor: '#009877' };
  c.results[0].bullets.push('Long additional line of editable content that wraps onto multiple lines <example>');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const width of [600, 375, 320]) {
    const mode = width > 480 ? 'desktop' : 'mobile';
    await page.setViewportSize({ width, height: 900 });
    for (const html of [renderResults(c, mode), generateEmailHTML([c], '', mode), cleanHtmlString(generateEmailHTML([c]))]) {
      await page.setContent(html.replace(/src="\/(elzonris-rate-\d+.png)"/g, (_, file) =>
        'src="data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../public', file)).toString('base64') + '"'));
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        const images = page.locator('img:visible');
        assert.deepEqual(await images.evaluateAll(nodes => nodes.map(n => n.alt)), ['54%', '77%', '46%']);
        const [a, b] = await images.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
        assert.ok(a.width > 45 && a.height > 45);
        assert.ok(width > 480 ? a.x < b.x && a.y === b.y : a.y < b.y && a.x === b.x);
        const bullet = page.getByText(/^Long additional/).and(page.locator('td:visible')).last();
        const checks = await bullet.evaluate(el => {
          const marker = el.previousElementSibling;
          return [getComputedStyle(el).webkitTextFillColor, getComputedStyle(marker).webkitTextFillColor,
            el.offsetHeight > 20, marker.getBoundingClientRect().top === el.getBoundingClientRect().top,
            document.body.scrollWidth <= innerWidth, el.textContent.endsWith('<example>')];
        });
        assert.deepEqual(checks, ['rgb(18, 52, 86)', 'rgb(221, 51, 17)', true, true, true, true]);
      }
    }
  }
});

test('Explicit black links and nested selections keep their ink in VSB and packaged HTML', () => {
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type: 'text', content: '<a href="/info" style="color:#000">Info</a><span style="-webkit-text-fill-color:#000"><span style="color:#009877">Green</span></span>' };
  for (const mode of [undefined, 'desktop', 'mobile']) {
    const html = cleanHtmlString(generateEmailHTML([c], '', mode));
    assert.match(html, /<a href="\/info" style="color:#000000 !important;/);
    assert.match(html, /-webkit-text-fill-color:#009877 !important;[^>]*>Green/);
  }
});

test('Results Charts applies outer gutters once and aligns resized images and formatted copy', async t => {
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { id: 'chart', type: 'elzonris-results', padding: '12px 42px 16px 36px', paddingEdited: true,
    backgroundColor: '#f4faf8', results: savedCharts.map((item, i) => ({
      ...item, imageWidth: [82, 62, 74][i], formats: {
        0: [{ start: 0, end: 1, script: 'sub' }],
        1: [{ start: 0, end: 3, ink: '#008466', bold: true, italic: true, size: 13 }],
        2: [{ start: 0, end: 1, script: 'super' }],
      },
    })) };
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const width of [600, 320]) {
    const mode = width === 600 ? 'desktop' : 'mobile';
    await page.setViewportSize({ width, height: 900 });
    for (const html of [renderResults(c, mode, true), generateEmailHTML([c], '', mode), cleanHtmlString(generateEmailHTML([c]))]) {
      assert.doesNotMatch(html, /data-result-field/);
      await page.setContent('<style>body{margin:0}</style>' + html.replace(/src="\/(elzonris-rate-\d+.png)"/g, (_, file) =>
        'src="data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../public', file)).toString('base64') + '"'));
      const bounds = await page.locator('.elzonris-fill-f4faf8:visible').boundingBox();
      assert.ok(Math.abs(bounds.x - 36) <= 1 && Math.abs(bounds.width - (width - 78)) <= 1);
      const spans = page.locator('span:visible');
      assert.equal(await spans.count(), 9);
      const props = await spans.filter({ hasText: "88%" }).evaluate(el => {
        const css = getComputedStyle(el);
        return [el.textContent, css.webkitTextFillColor, css.fontWeight, css.fontStyle, css.fontSize];
      });
      assert.deepEqual(props, ['88%', 'rgb(0, 132, 102)', '700', 'italic', '13px']);
      assert.equal(await spans.first().evaluate(e => getComputedStyle(e).verticalAlign), 'sub');
      assert.equal(await spans.nth(width === 600 ? 4 : 2).evaluate(e => getComputedStyle(e).verticalAlign), 'super');
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      if (width === 600) {
        assert.deepEqual(await page.locator('img:visible').evaluateAll(imgs => imgs.map(img => img.width)), [82, 62, 74]);
        const positions = await spans.evaluateAll(els => els.map(el => el.getBoundingClientRect().y));
        assert.equal(positions[0], positions[2]);
        assert.equal(positions[3], positions[7]);
      }
    }
  }
});

test('Results Charts keeps legacy copy when editing inline and balances four charts across rows', async t => {
  const { editResultCopy, removeResultBullet, resultCopy } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const saved = { ...savedCharts[0], title: '<literal>', formats: { 2: [{ start: 0, end: 3, italic: true }] } };
  const edited = editResultCopy(saved, 1, '<b>Edited</b> <span style="color:#009877">value</span>');
  assert.equal(resultCopy(edited, 0), '&lt;literal&gt;');
  assert.equal(resultCopy(edited, 2), resultCopy(saved, 2));
  assert.equal(resultCopy(removeResultBullet(edited, 0), 1), resultCopy(saved, 2));
  assert.equal(resultCopy(removeResultBullet(saved, 0), 1), resultCopy(saved, 2));
  const results = [{ ...edited, bulletAlign: 'center' }, ...savedCharts];
  const c = JSON.parse(JSON.stringify({ type: 'elzonris-results', results }));
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const mode of ['desktop', 'mobile', undefined]) {
    const width = mode === 'mobile' ? 375 : 600;
    await page.setViewportSize({ width, height: 900 });
    const html = cleanHtmlString(generateEmailHTML([c], '', mode));
    assert.doesNotMatch(html, /contenteditable|data-result-field|Click_to_edit/);
    await page.setContent(html);
    const positions = await page.locator('img:visible').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().y));
    assert.equal(positions.length, 4);
    assert.equal(new Set(positions).size, width === 600 ? 2 : 4);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      const bold = page.locator('b:visible').filter({ hasText: 'Edited' }).first();
      const markerGap = await bold.evaluate(el => el.getBoundingClientRect().left -
        el.closest('td').previousElementSibling.getBoundingClientRect().left);
      assert.ok(markerGap > 0 && markerGap <= 10);
      assert.deepEqual(await bold.evaluate(el => {
        const css = getComputedStyle(el);
        return [css.textAlign, css.webkitTextFillColor, getComputedStyle(el.nextElementSibling).webkitTextFillColor];
      }), ['center', 'rgb(86, 89, 89)', 'rgb(0, 152, 119)']);
    }
  }
});

test('New Results Charts and cleared rich copy leave only the images and half-pixel dividers', () => {
  const { DEFAULT_RESULTS, renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  assert.ok(DEFAULT_RESULTS.every(chart => chart.title === '' && chart.bullets.length === 0));
  const blank = { type: 'elzonris-results', padding: '0' };
  const cleared = { ...blank, results: DEFAULT_RESULTS.map(chart => ({
    ...chart, richText: true, title: '<div><br></div>', bullets: ['<b>&nbsp;</b>', ' ', '<span>\u200b</span>'],
  })) };
  for (const mode of ['desktop', 'mobile', undefined]) {
    const html = renderResults(blank, mode);
    assert.equal(renderResults(cleared, mode), html);
    assert.equal(renderResults(cleared, mode, false, { editing: true }), html);
    assert.doesNotMatch(html, /&bull;|results-copy|4px 5px 9px|data-result-field/);
    assert.match(html, /border-(left|top):0\.5px solid/);
    assert.equal(generateEmailHTML([blank], '', mode), generateEmailHTML([cleared], '', mode));
  }
});

test('Results dividers use lighter export borders while retaining canvas ink', () => {
  const { renderResults, DEFAULT_RESULTS } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type: 'elzonris-results', results: [...DEFAULT_RESULTS, DEFAULT_RESULTS[0]] };
  assert.match(renderResults(c, 'desktop'), /border-left:0\.5px solid #646464/);
  assert.match(renderResults(c, 'mobile'), /border-top:0\.5px solid #646464/);
  for (const mode of [undefined, 'desktop', 'mobile']) {
    const html = cleanHtmlString(generateEmailHTML([c], '', mode));
    assert.match(html, /border-top:0\.4px solid #939393/);
    if (mode !== 'mobile') assert.match(html, /border-left:0\.4px solid #939393/);
    const custom = { ...c, backgroundColor: '#000000', resultLineColor: '#00ff00' };
    assert.match(generateEmailHTML([custom], '', mode), /border-top:0\.4px solid #00b300/);
  }
});

test('Chart heading removal and marker choices stay local in canvas, VSB and email', () => {
  const { removeResultHeading, renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const first = { ...savedCharts[0], formats: { 0: [{ start: 0, end: 1, bold: true }], 1: [{ start: 0, end: 3, italic: true }] } };
  const removed = removeResultHeading(first);
  assert.equal(removed.formats[0], undefined);
  assert.deepEqual(removed.formats[1], first.formats[1]);
  assert.equal(first.title, 'CR/CRc rate*');
  const c = { type: 'elzonris-results', results: [
    { ...removed, marker: 'none', bullets: ['Plain text'] },
    { ...savedCharts[1], marker: 'dash', bullets: ['Dash text'] },
    { ...savedCharts[2], bullets: ['Dot text'] },
  ] };
  for (const mode of ['desktop', 'mobile', undefined]) {
    for (const html of [renderResults(c, mode), generateEmailHTML([c], '', mode)]) {
      assert.doesNotMatch(html, /CR\/CRc rate/);
      assert.match(html, />ORR</);
      assert.match(html, /<tr><td [^>]*><span [^>]*>Pla<\/span>in text/);
      assert.match(html, />-<\/td><td [^>]*>Dash text/);
      assert.match(html, />&bull;<\/td><td [^>]*>Dot text/);
    }
  }
});

test('ORSERDU ISI Select defaults to 6px and retains custom and zero gaps', () => {
  const { generateComponentHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'orserdu-isi-select');
  assert.equal(defaultProps.bulletTextGap, '6');
  for (const [bulletTextGap, expected] of [[undefined, 6], ['', 6], ['0', 0], ['4px', 4], ['12', 12]]) {
    const html = generateComponentHTML({ type, bulletTextGap, bulletItems: [{ normalText: 'Sample' }] });
    assert.ok(html.includes(`padding:0px ${expected}px 0px 0;background-color:transparent;white-space:nowrap;`));
  }
});

test('ORSERDU ISI Select spaces the heading and footer independently', () => {
  const { generateComponentHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'orserdu-isi-select');
  assert.equal(defaultProps.headingPadding, '0 0 10px 0');
  assert.equal(defaultProps.footerPadding, '14px 0 0 0');
  for (const props of [{}, defaultProps, { headingPadding: '0', footerPadding: '8px 0' }]) {
    const html = generateComponentHTML({ type, ...props, heading: 'Heading', footerLine: 'Footer' });
    for (const value of [props.headingPadding ?? '0 0 10px 0', props.footerPadding ?? '14px 0 0 0']) {
      assert.ok(html.includes(`<td style="padding:${value};background-color:transparent;">`));
    }
  }
});

test('Donuts centers a shared left-aligned bullet column under the desktop image', async t => {
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type: 'elzonris-results', results: savedCharts.map(chart => ({
    ...chart, bullets: ['Short', 'A longer line'],
  })) };
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 600, height: 500 } });
  for (const html of [renderResults(c, 'desktop'), generateEmailHTML([c], '', 'desktop'), cleanHtmlString(generateEmailHTML([c]))]) {
    await page.setContent(html);
    const images = page.locator('img:visible');
    const cells = page.locator('td.results-copy:visible').filter({ hasText: /^Short$/ });
    assert.equal(await cells.count(), 3);
    for (let i = 0; i < 3; i++) {
      const img = await images.nth(i).boundingBox();
      const center = await cells.nth(i).evaluate(cell => {
        const rect = cell.closest('table').getBoundingClientRect();
        const next = cell.parentElement.nextElementSibling.lastElementChild;
        if (getComputedStyle(cell).textAlign !== 'left' || cell.offsetLeft !== next.offsetLeft) return null;
        return rect.x + rect.width / 2;
      });
      assert.ok(Math.abs(center - img.x - img.width / 2) < 1);
    }
  }
});

test('Donuts markers follow the first baseline at compact and custom sizes', async t => {
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'elzonris-results');
  assert.equal(defaultProps.fontSize, '9px');
  assert.equal(defaultProps.lineHeight, '10px');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const overrides of [{}, { fontSize: '13px', lineHeight: '14px' }]) {
    const c = { type, ...defaultProps, ...overrides, results: [{
      ...savedCharts[0], richText: true, bullets: ['First<br>Second', '<span style="font-size:17px">Large</span>'],
    }] };
    for (const html of [renderResults(c, 'desktop'), generateEmailHTML([c], '', 'mobile')]) {
      await page.setContent(html);
      const metrics = await page.locator('td.results-copy').filter({ hasText: /^•$/ }).evaluateAll(markers =>
        markers.map(marker => {
          const text = marker.nextElementSibling;
          function baseline(node) {
            const probe = document.createElement('span');
            probe.style.display = 'inline-block';
            node.prepend(probe);
            return probe.getBoundingClientRect().top;
          }
          return [getComputedStyle(marker).fontSize, getComputedStyle(text).lineHeight, baseline(marker) - baseline(text)];
        }));
      assert.deepEqual(metrics, Array(2).fill([c.fontSize, c.lineHeight, 0]));
    }
  }
});

test('Donuts + Text keeps each caption below its image and stacks pairs on phones', async t => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'elzonris-comparison');
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type, ...defaultProps, resultBulletColor: '#009877' };
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const width of [600, 375, 320]) {
    const mode = width === 600 ? 'desktop' : 'mobile';
    await page.setViewportSize({ width, height: 600 });
    for (const html of [renderResults(c, mode), generateEmailHTML([c], '', mode), cleanHtmlString(generateEmailHTML([c]))]) {
      await page.setContent(html.replace(/src="\/(elzonris-rate-\d+.png)"/g, (_, file) =>
        'src="data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../public', file)).toString('base64') + '"'));
      const imgs = page.locator('img:visible');
      assert.equal(await imgs.count(), 2);
      const a = await imgs.first().boundingBox();
      const b = await imgs.last().boundingBox();
      assert.ok(width === 600 ? a.x < b.x && a.y === b.y : a.x === b.x && a.y < b.y);
      assert.ok((await page.locator('td.results-copy:visible').filter({ hasText: /^ORR$/ }).boundingBox()).y >= b.y + b.height);
      assert.ok((await page.locator('td.results-copy:visible').filter({ hasText: /Primary endpoint/ }).boundingBox()).x > a.x + a.width);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      for (const colorScheme of ['dark', 'light']) {
        await page.emulateMedia({ colorScheme });
        const dots = page.locator('td.results-copy:visible').filter({ hasText: /^•$/ });
        assert.equal(await dots.count(), 5);
        assert.equal(await dots.first().evaluate(el => getComputedStyle(el).webkitTextFillColor), 'rgb(0, 152, 119)');
      }
    }
  }
});

test('Basic Bullet Point marker gap is independent of item spacing for symbols and counters', async t => {
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const [markerType, bulletTextGap] of [['bullet', undefined], ['dash', '0'], ['arrow', '2'], ['check', '4'], ['square', '1'], ['number', '0'], ['roman', '3'], ['alpha', '8']]) {
    const c = { type: 'bullet-list', markerType, bulletTextGap, spaceBetweenItems: '7px',
      listItems: Array.from({ length: 10 }, (_, i) => 'Sample ' + i) };
    for (const mode of ['desktop', 'mobile', undefined]) {
      await page.setViewportSize({ width: mode === 'desktop' ? 600 : 375, height: 600 });
      await page.setContent(cleanHtmlString(generateEmailHTML([c], '', mode)));
      const gaps = await page.locator('td').filter({ hasText: /^Sample \d$/ }).evaluateAll(cells => cells.map(cell => {
        const range = document.createRange();
        range.selectNodeContents(cell.previousElementSibling);
        const right = range.getBoundingClientRect().right;
        range.selectNodeContents(cell);
        return Math.round(range.getBoundingClientRect().left - right);
      }));
      assert.deepEqual(gaps, Array(10).fill(Number(bulletTextGap ?? 5)), markerType);
      assert.equal(await page.locator('td[colspan="2"][height="7"]').count(), 9);
    }
  }
});

test('Prescribing Info preserves both editable destinations, tracking and spacing', async t => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'elzonris-prescribing-info');
  const { renderPrescribingInfo } = loadLib('elzonris-prescribing-info');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const browser = await require('playwright-core').chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  assert.ok(defaultProps.isiHref.endsWith('&utm_term=%%subscriberid%%#isi'));
  for (const props of [defaultProps, { ...defaultProps, piHref: 'https://example.com/a.pdf?x=1&y=2', isiHref: 'https://example.com/#safety', piTitle: 'Read "PI"' }]) {
    const c = { type, ...props };
    for (const mode of ['desktop', 'mobile', undefined]) {
      await page.setViewportSize({ width: mode === 'desktop' ? 600 : 320, height: 500 });
      await page.setContent(mode ? generateEmailHTML([c], '', mode) : cleanHtmlString(generateEmailHTML([c])));
      const links = page.locator('a');
      assert.deepEqual(await links.evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))), [c.piHref, c.isiHref]);
      assert.equal(await links.first().getAttribute('title'), c.piTitle ?? null);
      assert.deepEqual(await links.first().evaluate(a => {
        const cell = a.closest('td');
        return [getComputedStyle(a).color, getComputedStyle(cell).lineHeight, cell.parentElement.nextElementSibling.offsetHeight, document.body.scrollWidth <= innerWidth];
      }), ['rgb(0, 152, 119)', '14px', 2, true]);
    }
  }
  assert.doesNotMatch(renderPrescribingInfo({ type, piHref: 'javascript:void(0)' }), /<a /);
});

test('Donuts + Text applies independent gaps only at divider edges', () => {
  const { componentTypes } = loadTypeScript(path.resolve(__dirname, '../data/component-types.tsx'));
  const { type, defaultProps } = componentTypes.find(c => c.type === 'elzonris-comparison');
  const { renderResults } = loadLib('elzonris-results');
  const { generateEmailHTML } = loadLib('email-generator');
  const { cleanHtmlString } = loadLib('html-cleaner');
  const c = { type, ...defaultProps, resultImageTextGap: 18, resultDividerSpacing: { left: 9, right: 0, above: 0, below: 17 } };
  for (const mode of ['desktop', 'mobile', undefined]) {
    for (const html of [renderResults(c, mode), cleanHtmlString(generateEmailHTML([c], '', mode))]) {
      assert.match(html, /padding:0 25px 0 20px/);
      assert.match(html, /padding-left:18px/);
      assert.match(renderResults({ ...c, resultImageTextGap: 0 }, mode), /padding-left:0px/);
      if (mode !== 'mobile') {
        assert.match(html, /padding:0 9px 0 4px/);
        assert.match(html, /border-left:1px solid #c8c8c8;padding:0 4px 0 0px/);
      }
      if (mode !== 'desktop') {
        assert.match(html, /padding-bottom:0px;/);
        assert.match(html, /border-top:1px solid #c8c8c8;padding-top:17px;/);
      }
    }
  }
  assert.doesNotMatch(renderResults({ ...c, results: c.results.slice(0, 1) }), /padding:0 9px|padding-top:17px/);
});
