// Exercise the real encoder from each userscript and the bundled Lua decoder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

const root = resolve(__dirname, '..');
const video = 'https://www.youtube.com/watch?v=abc&list=xyz|123';
const page = 'https://example.org/x?q=1#private';

for (const mac of [false, true]) {
  const file = mac ? 'Handlers Helper macOS.user.js' : 'Handlers Helper.user.js';
  const script = readFileSync(resolve(root, 'userscript', file), 'utf8');
  for (const [direction, action] of [['mpv', 'play'], ['pipe', 'mpvy'], ['ytdl', 'ytdl'], ['ytdla', 'ytdla']]) {
    test(file + ' → ' + action, () => {
      const location = new URL(page);
      const context = vm.createContext({
        window: { addEventListener() {} }, document: { addEventListener() {} }, location,
        TextEncoder, URL, btoa, GM_getValue: (_, fallback) => fallback,
        GM_registerMenuCommand() {}, GM_addStyle() {},
      });
      vm.runInContext(script, context, { filename: file });
      context.EA({ url: video, kind: 'link' }, direction);
      assert.ok(location.href.startsWith('mpv://' + action + '/'));
      const link = mac ? location.href.slice('mpv://'.length) : location.href;
      execFileSync('luajit', ['_tests/handlers.lua', mac ? 'darwin' : 'windows',
        action, link, video.replace('|', '%7C'), page.split('#')[0]], { cwd: root, stdio: "inherit" });
    });
  }
}

for (const mac of [false, true]) {
  const file = mac ? 'Handlers Helper macOS.user.js' : 'Handlers Helper.user.js';
  test(file + ' never collects a link that would sink the batch', () => {
    const listeners = {};
    const target = {
      addEventListener(name, fn) { (listeners[name] ??= []).push(fn); },
      removeEventListener() {},
    };
    const location = new URL(page);
    const context = vm.createContext({
      window: target, document: target, location, TextEncoder, URL, btoa,
      setTimeout(fn) { fn(); return 1; }, clearTimeout() {},
      GM_getValue: (_, fallback) => fallback, GM_registerMenuCommand() {}, GM_addStyle() {},
    });
    vm.runInContext(readFileSync(resolve(root, 'userscript', file), 'utf8'), context, { filename: file });
    let prevented = 0;
    for (const href of ['javascript:void(0)', 'mailto:a@example.org', video]) {
      const link = { nodeType: 1, tagName: 'A', href };
      const event = {
        button: mac ? 0 : 2, altKey: true, clientX: 5, clientY: 5, composedPath: () => [link],
        preventDefault() { prevented++; }, stopImmediatePropagation() {},
      };
      for (const fn of listeners[mac ? 'click' : 'mousedown']) fn(event);
    }
    assert.equal(prevented, mac ? 1 : 0);
    context.EA({ url: 'https://example.org/other', kind: 'link' }, 'mpv');
    execFileSync('luajit', ['_tests/handlers.lua', 'windows', 'play', location.href,
      video.replace('|', '%7C'), page.split('#')[0]], { cwd: root, stdio: 'inherit' });
  });
}

// Event orders and positions as recorded from Firefox 162 on Linux, plus the broken 'dragend'
// positions of Mozilla bug 1773886.
for (const mac of [false, true]) {
  const file = mac ? 'Handlers Helper macOS.user.js' : 'Handlers Helper.user.js';
  const source = readFileSync(resolve(root, 'userscript', file), 'utf8');
  for (const [name, app, steps, hint = null] of [
    ['a sound dragend', 'play', [['dragover', 700, 318], ['dragend', 700, 318]], 'mpv'],
    ['a dragend far off', 'play', [['dragover', 700, 318], ['dragend', -748, -506]], 'mpv'],
    ['a dragend at 0,0', 'play', [['dragover', 700, 318], ['dragend', 0, 0]], 'mpv'],
    ['a dragend pointing the wrong way', 'play', [['dragover', 700, 318], ['dragend', 380, 600]], 'mpv'],
    ['a release that sends its own dragleave', 'play',
      [['dragover', 700, 318], ['dragleave', 700, 318], ['dragend', -748, -506]], 'mpv'],
    ['a return to the start', null, [['dragover', 700, 318], ['dragover', 385, 320], ['dragend', 900, 318]]],
    ['a drop on the tab bar', null, [['dragover', 380, 14], ['dragleave', 380, -11], ['dragend', 380, -62]]],
    ['a drop on the desktop', null, [['dragover', 380, 710], ['dragleave', 0, -85], ['dragend', 380, 738]]],
    ['a drop in a subframe', 'ytdl',
      [['dragover', 230, 400], ['dragleave', 212, 494], ['wait', 400], ['dragend', 370, 600]], 'stream'],
    ['a cancelled drag', null, [['dragover', 700, 318], ['dragend', 700, 318, true]], 'mpv'],
  ]) {
    test(file + ' drop point: ' + name, () => {
      const listeners = {}, shown = [];
      let now = 1000;
      const target = {
        innerWidth: 1000, innerHeight: 715,
        addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      };
      target.self = target.top = target;
      const label = { style: { setProperty() {} }, set textContent(text) { shown.push(text); } };
      const location = new URL(page);
      const context = vm.createContext({
        window: target, location, TextEncoder, URL, btoa, Date: { now: () => now },
        document: { ...target, body: { appendChild() {} }, createElement: () => label },
        GM_getValue: (_, fallback) => fallback, GM_registerMenuCommand() {}, GM_addStyle() {},
      });
      vm.runInContext(source, context, { filename: file });
      const link = { nodeType: 1, tagName: 'A', href: video };
      const emit = (type, clientX, clientY, mozUserCancelled = false) => {
        for (const fn of listeners[type] || []) {
          fn({ clientX, clientY, relatedTarget: null, dataTransfer: { mozUserCancelled }, composedPath: () => [link] });
        }
      };
      emit('dragstart', 380, 318);
      for (const [type, ...args] of steps) {
        now += type === 'wait' ? args[0] : 5;
        if (type !== 'wait') emit(type, ...args);
      }
      assert.equal(location.href.startsWith('mpv://') ? location.href.split('/')[2] : null, app);
      if (hint) assert.equal(shown[0], hint);
    });
  }
}
