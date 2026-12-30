// Runs the userscript on a minimal DOM whose innerHTML throws, as Trusted Types makes it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

const root = resolve(__dirname, '..');
const file = 'userscript/m3u8.user.js';
const source = readFileSync(resolve(root, file), 'utf8');
const playlist = '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\na.ts\n#EXT-X-ENDLIST\n';
const sleep = ms => new Promise(done => setTimeout(done, ms));

function fixture({ page = 'https://example.org/x', values = new Map(), title = '', top } = {}) {
  const nodes = [], opened = [];
  class Node {
    constructor(tag) {
      this.tag = tag; this.nodeType = 1; this.css = {}; this.dataset = {}; this.on = {};
      nodes.push(this);
    }
    get style() { return this.css; }
    set style(text) { this.css = { cssText: text }; }
    set innerHTML(_) { throw new TypeError('TrustedHTML required'); }
    appendChild(node) { return node; }
    append() {} after() {} remove() {} setAttribute() {}
    attachShadow() { this.host = true; return new Node('shadow'); }
    addEventListener(name, fn) { this.on[name] = fn; }
    setPointerCapture() {}
    querySelectorAll() { return []; }
  }
  const listeners = {};
  class Response {
    constructor(url, body) { this.url = url; this.body = body; this.ok = true; }
    async text() { return this.body; }
    async arrayBuffer() {}
    async blob() {}
  }
  class XHR { open() {} }
  const w = {
    Response, XMLHttpRequest: XHR, innerWidth: 1000, innerHeight: 700,
    addEventListener(name, fn) { (listeners[name] ??= new Set()).add(fn); },
    removeEventListener(name, fn) { listeners[name]?.delete(fn); }
  };
  w.self = w; w.top = top || w;
  const context = vm.createContext({
    window: w, unsafeWindow: w, location: new URL(page), URL, URLSearchParams, TextEncoder, TextDecoder, btoa,
    setTimeout, console, addEventListener: w.addEventListener,
    get innerWidth() { return w.innerWidth; }, get innerHeight() { return w.innerHeight; },
    MutationObserver: class { observe() {} },
    DOMParser: class { parseFromString() { throw new TypeError('TrustedHTML required'); } },
    document: {
      title, documentElement: new Node('html'), addEventListener() {},
      createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag)
    },
    GM_getValue: (key, fallback) => values.has(key) ? values.get(key) : fallback,
    GM_setValue: (key, value) => values.set(key, value),
    GM_deleteValue: key => values.delete(key),
    GM_openInTab: url => opened.push(url)
  });
  vm.runInContext(source, context, { filename: file });
  return {
    w, values, opened,
    find: name => nodes.filter(node => node.className === name),
    root: nodes.find(node => node.host),
    emit(name, event) { for (const fn of [...(listeners[name] || [])]) fn(event); },
    async detect(url, body = playlist) { await new Response(url, body).text(); await sleep(0); }
  };
}

for (const [name, media, page, referer] of [
  ['plain', 'https://cdn.example/a.m3u8?t=1', 'https://example.org/x', 'https://example.org/x'],
  ['token with |', 'https://cdn.example/a.m3u8?t=1|2', 'https://example.org/x', 'https://example.org/x'],
  ['JSON in the page fragment', 'https://cdn.example/a.m3u8', 'https://example.org/x#/w?q={"a":1}', 'https://example.org/x'],
  ['JSON in the page query', 'https://cdn.example/a.m3u8', 'https://example.org/x?q={1}', 'https://example.org/x?q=%7B1%7D']
]) {
  test('MPV link is accepted by protocol_hook: ' + name, async () => {
    const f = fixture({ page });
    await f.detect(media);
    const [button] = f.find('mpv-btn');
    execFileSync('luajit', ['_tests/handlers.lua', 'windows', 'play', button.href,
      media.replace('|', '%7C'), referer], { cwd: root, stdio: 'inherit' });
  });
}

test('a DASH manifest is still listed when Trusted Types refuses the parser', async () => {
  const f = fixture();
  await f.detect('https://cdn.example/a.mpd', '<MPD type="static"></MPD>');
  assert.equal(f.find('m3u8-item').length, 1);
});

test('an iframe waits for a title that arrives after the message announcing it', async () => {
  const top = {};
  const f = fixture({ top });
  top.postMessage = () => {
    f.emit('message', { source: top, data: '3j4t9uj349-gm-top-title-name:top-title-1-abc' });
    setTimeout(() => f.values.set('top-title-1-abc', 'Tập 1'), 60);
  };
  await f.detect('https://cdn.example/a.m3u8');
  await f.find('download-btn').at(-1).on.click();
  const params = new URLSearchParams(new URL(f.opened[0]).hash.slice(1));
  assert.equal(params.get('filename'), 'Tập 1');
  assert.equal(f.values.has('top-title-1-abc'), false);
});

test('the panel returns to its place after the window shrinks and grows back', async () => {
  const f = fixture({ values: new Map([['x', 600], ['y', 400]]) });
  await sleep(0);
  const at = () => [f.root.style.right, f.root.style.top];
  assert.deepEqual(at(), ['600px', '400px']);
  Object.assign(f.w, { innerWidth: 400, innerHeight: 300 });
  f.emit('resize');
  assert.deepEqual(at(), ['350px', '250px']);
  Object.assign(f.w, { innerWidth: 1000, innerHeight: 700 });
  f.emit('resize');
  assert.deepEqual(at(), ['600px', '400px']);
});
