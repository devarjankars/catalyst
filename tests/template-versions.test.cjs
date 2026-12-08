const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../services/firebase-service.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });

function mockService(initial) {
  let draft = initial;
  const versions = [];
  const snapshot = () => ({ data: () => draft });
  const firestore = {
    Timestamp: class {},
    doc: (_db, ...segments) => segments,
    collection: (_db, ...segments) => segments,
    orderBy: (field, direction) => ({ field, direction }),
    query: (collection, order) => ({ collection, order }),
    getDocs: async ({ order }) => ({
      docs: [...versions].sort((left, right) => right.data()[order.field] - left.data()[order.field]),
    }),
    addDoc: async (_collection, data) => {
      const id = String(versions.length + 1);
      versions.push({ id, data: () => data });
      return { id };
    },
    runTransaction: async (_db, callback) => callback({
      get: async () => snapshot(),
      update: (_ref, changes) => { draft = { ...draft, ...changes }; },
    }),
  };
  const service = {};
  new Function('require', 'exports', outputText)(name => ({
    'firebase/firestore': firestore,
    'firebase/storage': {},
    '@/lib/firebase': { db: {}, storage: null, firebaseProjectId: 'test' },
    '@/lib/standard-template-sources': {},
  })[name], service);
  return { ...service, draft: () => draft, versions };
}

test('a stale editor cannot overwrite the latest saved draft', async () => {
  const timestamp = new Date('2026-12-08T00:00:00Z');
  const { firebaseService, TemplateRevisionConflictError, draft } = mockService({ updatedAt: timestamp, name: 'Project' });

  const latest = await firebaseService.updateTemplate('shared-project', { preheaderText: 'Latest work' }, timestamp);
  assert.ok(latest.updatedAt > timestamp);
  await assert.rejects(
    firebaseService.updateTemplate('shared-project', { preheaderText: 'Stale edit' }, timestamp),
    TemplateRevisionConflictError,
  );
  assert.equal(draft().preheaderText, 'Latest work');
});

test('named versions and recovery backups use the same history as older versions', async () => {
  const { firebaseService, versions } = mockService({});
  const legacy = { name: 'Before draft save', content: { components: [] }, savedAt: new Date(0) };
  versions.push({ id: 'legacy', data: () => legacy });
  const content = { components: [], optionMode: 'two', option2Components: [], preheaderText: 'Snapshot' };
  await firebaseService.saveTemplateVersion('project', 'Approved copy', content);
  await firebaseService.saveTemplateVersion('project', 'Before restore', content, 'restore');

  const history = await firebaseService.listTemplateVersions('project');
  assert.equal(history.find(version => version.id === 'legacy').kind, 'draft');
  assert.equal(history.find(version => version.name === 'Approved copy').kind, 'named');
  const backup = history.find(version => version.name === 'Before restore');
  assert.equal(backup.kind, 'restore');
  assert.deepEqual(backup.content, content);
});

test('accepting a saved draft retains newer canvas edits and marks only the saved snapshot clean', () => {
  const source = fs.readFileSync(path.join(__dirname, '../store/email-builder-store.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  new Function('require', 'exports', outputText)(name => {
    if (name === '@/services/firebase-service') return { firebaseService: {} };
    if (name === 'zustand/middleware') return { devtools: fn => fn, persist: fn => fn };
    return require(name);
  }, exports);

  const store = exports.useEmailBuilderStore;
  const saved = {
    id: 'project', name: 'Saved email', components: [{ id: 'text', content: 'Captured body' }],
    optionMode: 'two', optionSubMode: 'completely-different',
    option2Components: [{ id: 'option-2', content: 'Captured option' }], preheaderText: 'Captured preheader',
  };
  const newer = {
    components: [{ id: 'text', content: 'Newer body' }],
    option2Components: [{ id: 'option-2', content: 'Newer option' }],
    preheaderText: 'Newer preheader',
  };
  store.setState({
    ...newer, optionMode: saved.optionMode, optionSubMode: saved.optionSubMode,
    selectedComponent: 'option-2', activeOption: 2, isNewTemplate: true,
  });
  store.getState().acceptSavedTemplate(saved);

  const after = store.getState();
  assert.deepEqual(after.components, newer.components);
  assert.deepEqual(after.option2Components, newer.option2Components);
  assert.equal(after.preheaderText, newer.preheaderText);
  assert.equal(after.activeOption, 2);
  assert.equal(after.selectedComponent, 'option-2');
  assert.deepEqual(after.originalComponents, saved.components);
  assert.equal(after.hasUnsavedTemplate, false);
  assert.equal(after.hasComponentChanges, true);

  store.getState().acceptSavedTemplate({ ...saved, ...newer });
  assert.equal(store.getState().hasComponentChanges, false);
});
