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
