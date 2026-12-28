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
