const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { checkMeta, checkVersion, isNewer } = require('../tools/check-userscripts.cjs');

const read = file => readFileSync(join(__dirname, '../userscript', file), 'utf8');

// Chỉ đủ những gì các script nhỏ này dùng tới.
function setup(file, { stored = {}, answer = null } = {}) {
  const listeners = { window: {}, document: {} };
  const on = side => (type, fn) => { (listeners[side][type] ??= []).push(fn); };
  const store = { ...stored }, menu = new Map(), styles = [], timers = new Map();
  let id = 0;
  const makeElement = tagName => ({
    tagName, style: {}, events: {}, isConnected: false,
    addEventListener(type, fn) { this.events[type] = fn; },
    remove() { this.isConnected = false; }
  });
  const attached = [];
  const body = { tagName: 'BODY', appendChild(el) { el.isConnected = true; if (!attached.includes(el)) attached.push(el); } };
  const calls = [];
  const document = {
    domain: 'a.test', body, head: body, fullscreenElement: null,
    documentElement: { tagName: 'HTML', requestFullscreen() { calls.push('enter'); } },
    exitFullscreen() { calls.push('exit'); },
    createElement: tag => makeElement(tag.toUpperCase()),
    querySelector: () => document.video,
    video: { requestFullscreen() { calls.push('enter'); } },
    addEventListener: on('document')
  };
  const window = { document, addEventListener: on('window'), prompt: () => answer };
  const context = vm.createContext({
    window, document, location: { hostname: 'a.test', origin: 'https://a.test' },
    setTimeout: fn => { timers.set(++id, fn); return id; },
    clearTimeout: key => timers.delete(key),
    GM_getValue: (key, fallback) => key in store ? store[key] : fallback,
    GM_setValue: (key, value) => { store[key] = value; },
    GM_addStyle: textContent => { const el = { textContent, isConnected: true }; styles.push(el); return el; },
    GM_registerMenuCommand: (label, fn) => { menu.set(++id, { label, fn }); return id; },
    GM_unregisterMenuCommand: key => menu.delete(key)
  });
  vm.runInContext(read(file), context);
  return {
    window, document, store, styles, calls, attached, timers,
    labels: () => [...menu.values()].map(item => item.label),
    click: label => [...menu.values()].find(item => item.label.startsWith(label)).fn(),
    emit(side, type, event = {}) {
      event = { type, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; }, ...event };
      for (const fn of listeners[side][type] ?? []) fn(event);
      return event;
    }
  };
}

test('TextZoomAuto: auto-inject applies at once, and off again keeps other sites', () => {
  const f = setup('textzoomauto.user.js', { stored: { autoinjectTextZoomAuto: '["b.test"]' } });
  assert.equal(f.styles.length, 0);
  f.click('Auto-Inject');
  assert.match(f.styles[0].textContent, /font-size:20px/);
  assert.deepEqual(JSON.parse(f.store.autoinjectTextZoomAuto), ['b.test', 'a.test']);
  assert.ok(f.labels().includes('Stop Auto-Injecting on a.test'));
  f.click('Stop');
  assert.deepEqual(JSON.parse(f.store.autoinjectTextZoomAuto), ['b.test']);
  assert.equal(f.labels().length, 5);
});

test('TextZoomAuto: a size change shows at once, a bad or stored NaN size is ignored', () => {
  const f = setup('textzoomauto.user.js', {
    answer: 'abc', stored: { autoinjectTextZoomAuto: '["a.test"]', 'valueTextZoomAutoa.test': NaN }
  });
  assert.match(f.styles[0].textContent, /font-size:20px/);
  f.click('+');
  assert.equal(f.styles.length, 1);
  assert.match(f.styles[0].textContent, /font-size:21px/);
  f.click('Set');
  assert.equal(f.store['valueTextZoomAutoa.test'], 21);
});

test('PreventPageVisibilityAuto: hides leaving the page, leaves form fields and hover menus alone', () => {
  const f = setup('disablepagevisibilityauto.user.js');
  f.click('Auto-Inject');
  assert.equal(f.document.hidden, false);
  assert.equal(f.document.hasFocus(), true);
  const input = { nodeType: 1, tagName: 'INPUT' };
  for (const type of ['focus', 'blur', 'mouseleave']) {
    assert.equal(f.emit('window', type, { target: input }).stopped, false, type);
    assert.equal(f.emit('window', type, { target: f.window }).stopped, true, type);
    assert.equal(f.emit('window', type, { target: { tab: 'window thật, khác window bọc ngoài' } }).stopped, true, type);
  }
  assert.equal(f.emit('window', 'visibilitychange', { target: f.document }).stopped, true);
  assert.equal(f.emit('window', 'mouseleave', { target: Object.assign(f.document.documentElement, { nodeType: 1 }) }).stopped, true);
  // An editor iframe makes its own body editable and listens for focus there.
  assert.equal(f.emit('window', 'focus', { target: Object.assign(f.document.body, { nodeType: 1 }) }).stopped, false);
});

test('Fullscreen button: one button, gone after a while and after use', () => {
  const f = setup('fullscreenbuttonmobile.user.js');
  for (let i = 0; i < 3; i++) f.emit('window', 'dblclick', { clientX: 100, clientY: 100 });
  assert.equal(f.attached.length, 1);
  const [button] = f.attached;
  assert.equal(f.timers.size, 1);
  [...f.timers.values()][0]();
  assert.equal(button.isConnected, false);
  f.emit('window', 'dblclick', { clientX: 1, clientY: 1 });
  button.events.click();
  assert.equal(button.isConnected, false);
  assert.deepEqual(f.calls, ['enter']);
});

test('Fullscreen button: three fingers toggle once, on release', () => {
  const f = setup('fullscreenbuttonmobile.user.js');
  const touch = (type, count) => f.emit('window', type, { touches: { length: count } });
  touch('touchstart', 1); touch('touchend', 0);
  assert.deepEqual(f.calls, []);
  touch('touchstart', 2); touch('touchstart', 3); touch('touchend', 2); touch('touchend', 0);
  assert.deepEqual(f.calls, ['enter']);
  f.document.fullscreenElement = {};
  touch('touchstart', 3); touch('touchend', 0);
  assert.deepEqual(f.calls, ['enter', 'exit']);
});

test('Mobile YouTube hotkey: toggles, and keeps quiet while typing', () => {
  const f = setup('mobileyoutubefullscreenhotkey.user.js');
  const press = (target, extra) => f.emit('document', 'keydown', { key: 'f', composedPath: () => [target], ...extra });
  press({ tagName: 'INPUT' });
  press({ tagName: 'DIV', isContentEditable: true });
  press({ tagName: 'BODY' }, { ctrlKey: true });
  assert.deepEqual(f.calls, []);
  press({ tagName: 'BODY' });
  f.document.fullscreenElement = {};
  press({ tagName: 'BODY' });
  assert.deepEqual(f.calls, ['enter', 'exit']);
  f.document.fullscreenElement = null;
  f.document.video = null;
  press({ tagName: 'BODY' }); // No player on the page yet.
  assert.equal(f.calls.length, 2);
});

test('InstantPage: no link and SVG links are skipped, page links still prefetch', () => {
  // Take the link filter alone: the rest of the script needs a full page to start.
  const body = read('instantpagesuperlite.user.js').match(/^function m\(o\) \{[\s\S]*?^\}/m)[0];
  const eligible = vm.runInNewContext(
    `let t, e, n, a; ${read('instantpagesuperlite.user.js').match(/^var EXCLUDE = .*$/m)[0]} const location = { origin: 'https://a.test', protocol: 'https:' }; ${body}; m`
  );
  const link = href => ({ href, origin: 'https://a.test', protocol: 'https:', search: '', hash: '', dataset: {} });
  assert.ok(!eligible(null));
  assert.ok(!eligible({ href: { baseVal: '/x' }, dataset: {} }));
  assert.ok(!eligible(link('https://a.test/logout')));
  assert.ok(eligible(link('https://a.test/next')));
  for (const word of ['next', 'model-3', 'delivery', 'accreditation', 'edition-2', 'designing']) {
    assert.ok(eligible(link('https://a.test/' + word)), word);
  }
  for (const word of ['logout', 'item/del', 'postdel', 'delete-5', 'edit/5', 'editpost', 'cart/pay', 'signin', 'create', 'reset']) {
    assert.ok(!eligible(link('https://a.test/' + word)), word);
  }
});

test('metadata check: versions', () => {
  assert.ok(isNewer('1.10', '1.9'));
  assert.ok(isNewer('0.42.25-vn2', '0.42.25-vn1'));
  assert.ok(!isNewer('1.1', '1.1.0'));
  const script = (version, code) => `// ==UserScript==\n// @version ${version}\n// ==/UserScript==\n${code}`;
  assert.deepEqual(checkVersion(script('1.0', 'a'), null), []);
  assert.deepEqual(checkVersion(script('1.0', 'a'), script('1.0', 'a')), []);
  assert.equal(checkVersion(script('1.0', 'b'), script('1.0', 'a')).length, 1);
  assert.deepEqual(checkVersion(script('1.1', 'b'), script('1.0', 'a')), []);
});

test('metadata check: required fields and update source', () => {
  assert.equal(checkMeta('x.user.js', 'no header').length, 1);
  const good = read('textzoomauto.user.js');
  assert.deepEqual(checkMeta('textzoomauto.user.js', good), []);
  assert.equal(checkMeta('other.user.js', good).length, 2);
  assert.equal(checkMeta('textzoomauto.user.js', good.replace(/^\/\/ @description .*\n/m, '')).length, 1);
});
