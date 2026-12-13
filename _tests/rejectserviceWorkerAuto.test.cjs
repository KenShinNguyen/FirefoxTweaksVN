// Run with node --test _tests/rejectserviceWorkerAuto.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const source = readFileSync(join(__dirname, '../userscript/rejectserviceWorkerAuto.user.js'), 'utf8');
const key = 'autoinjectrejectserviceWorkerAuto';
const host = 'video.example';
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture({ stored = '[]', getRegistrations, frame = false, staticMenu = false } = {}) {
  class Container {
    register() { return 'original'; }
  }
  const sw = new Container();
  sw.getRegistrations = getRegistrations;
  sw.controller = {};
  const page = { navigator: { serviceWorker: sw }, ServiceWorkerContainer: Container, DOMException, Promise };
  const menus = new Map();
  const listeners = [];
  const api = {
    unsafeWindow: page, window: { self: page, top: frame ? {} : page },
    navigator: { language: 'en' }, location: { hostname: host },
    GM_getValue(k) { assert.equal(k, key); return stored; },
    GM_setValue(k, value) {
      assert.equal(k, key);
      const old = stored;
      stored = value;
      for (const fn of listeners) fn(k, old, value, false);
    },
    GM_addValueChangeListener(k, fn) { assert.equal(k, key); listeners.push(fn); },
    GM_registerMenuCommand(title, fn) {
      const id = Symbol();
      menus.set(id, { title, fn });
      return id;
    }
  };
  if (!staticMenu) api.GM_unregisterMenuCommand = id => menus.delete(id);
  const run = () => vm.runInNewContext(source, api);
  const menu = prefix => [...menus.values()].find(item => item.title.startsWith(prefix));
  return { page, sw, menus, run, menu, set: value => api.GM_setValue(key, JSON.stringify(value)),
    read: () => JSON.parse(stored), click: prefix => menu(prefix).fn() };
}

test('blocks immediately, ignores duplicates, preserves a later patch', async () => {
  const f = fixture({ stored: 'invalid JSON' });
  f.run();
  const blocked = f.sw.register;
  f.run();
  assert.equal(f.sw.register, blocked);
  assert.equal(f.menus.size, 2);
  await assert.rejects(blocked.call(f.sw, '/sw.js'), { name: 'SecurityError' });
  const other = () => 'other';
  Object.getPrototypeOf(f.sw).register = other;
  f.click('Allow');
  assert.equal(f.sw.register, other);
});

test('keeps old exceptions and page-only overrides across unrelated edits', () => {
  const f = fixture({ stored: JSON.stringify([host, 'other.example']) });
  f.run();
  assert.equal(f.sw.register(), 'original');
  f.click('Block on');
  f.set([host, 'other.example', 'new.example']);
  assert.ok(f.menu('Pause'));
  f.click('Pause');
  f.click('Block Service');
  assert.deepEqual(f.read(), ['other.example', 'new.example']);
  f.click('Allow');
  assert.equal(f.sw.register(), 'original');
  assert.equal(f.menus.size, 2);
});

test('frames follow host changes without adding menus', () => {
  const f = fixture({ frame: true });
  const native = f.sw.register;
  f.run();
  assert.notEqual(f.sw.register, native);
  f.set([host]);
  assert.equal(f.sw.register, native);
  f.set([]);
  assert.notEqual(f.sw.register, native);
  assert.equal(f.menus.size, 0);
});

test('a failed or unrelated unregister does not suggest a reload', async () => {
  const f = fixture({ getRegistrations: () => [
    { active: f.sw.controller, unregister: () => false },
    { active: {}, unregister: () => true }
  ] });
  f.run();
  await flush();
  assert.equal(f.menu('Reload'), undefined);
});

test('one failed scope does not mask a successful controller removal', async () => {
  const f = fixture({ getRegistrations: () => [
    { unregister() { throw Error('denied'); } },
    { unregister: () => Promise.reject(Error('failed')) },
    { active: f.sw.controller, unregister: () => true }
  ] });
  f.run();
  await flush();
  assert.ok(f.menu('Reload'));
  f.click('Allow');
  assert.equal(f.menu('Reload'), undefined);
});

test('an opt-out cancels pending enumeration, even after re-enabling', async () => {
  let calls = 0;
  const pending = Promise.withResolvers();
  const f = fixture({ getRegistrations: () => pending.promise });
  f.run();
  f.click('Allow');
  f.click('Block Service');
  pending.resolve([{ unregister() { calls++; return true; } }]);
  await flush();
  assert.equal(calls, 1);
});

test('an opt-out suppresses late reload prompts', async () => {
  const pending = Promise.withResolvers();
  const f = fixture({ getRegistrations: () => [
    { active: f.sw.controller, unregister: () => pending.promise }
  ] });
  f.run();
  await flush();
  f.click('Allow');
  pending.resolve(true);
  await flush();
  assert.equal(f.menu('Reload'), undefined);
});

test('frozen prototypes leave no claim on the page', () => {
  const f = fixture();
  Object.freeze(Object.getPrototypeOf(f.sw));
  f.run();
  assert.equal(f.sw.register(), 'original');
  assert.equal(f.page.__rejectserviceWorkerAuto__, undefined);
  assert.equal(f.menus.size, 0);
});

test('managers without menu removal keep usable commands without duplicates', () => {
  const f = fixture({ staticMenu: true });
  f.run();
  f.click('Toggle Service');
  assert.equal(f.sw.register(), 'original');
  f.click('Toggle Service');
  assert.deepEqual(f.read(), []);
  assert.equal(f.menus.size, 2);
});

test('a page-only block never removes registrations shared with other tabs', async () => {
  let calls = 0;
  const f = fixture({ stored: JSON.stringify([host]), getRegistrations: () => [
    { unregister() { calls++; return true; } }
  ] });
  f.run();
  f.click('Block on');
  await flush();
  assert.equal(calls, 0);
  await assert.rejects(f.sw.register('/sw.js'), { name: 'SecurityError' });
  f.click('Block Service');
  await flush();
  assert.equal(calls, 1);
});

test('denied service worker access leaves the registration block in place', async () => {
  const f = fixture();
  Object.defineProperty(f.page.navigator, 'serviceWorker', { get() { throw new Error('denied'); } });
  f.run();
  await assert.rejects(f.sw.register('/sw.js'), { name: 'SecurityError' });
  f.click('Allow');
  assert.equal(f.sw.register(), 'original');
});
