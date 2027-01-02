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

function fixture({ page = 'https://example.org/x', values = new Map(), title = '', top, referrer = '' } = {}) {
  const nodes = [], opened = [], menu = new Map();
  let menuId = 0;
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
  // Assigning location.href navigates; the page itself stays where it is.
  const url = new URL(page), navigated = [];
  const location = { get href() { return url.href; }, set href(to) { navigated.push(to); } };
  for (const key of ['origin', 'hostname', 'pathname', 'hash']) location[key] = url[key];
  const mediaEvents = {};
  w.URL = class extends URL { static createObjectURL() { return 'blob:https://example.org/1'; } };
  w.MediaSource = class { addSourceBuffer() {} };
  const context = vm.createContext({
    window: w, unsafeWindow: w, location, navigator: { language: 'en' }, WeakRef, URL, URLSearchParams, TextEncoder, TextDecoder, btoa,
    setTimeout, console, addEventListener: w.addEventListener,
    get innerWidth() { return w.innerWidth; }, get innerHeight() { return w.innerHeight; },
    MutationObserver: class { observe() {} },
    DOMParser: class { parseFromString() { throw new TypeError('TrustedHTML required'); } },
    document: {
      title, referrer, querySelector: () => null, documentElement: new Node('html'), addEventListener(name, fn) { mediaEvents[name] = fn; },
      createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag)
    },
    GM_getValue: (key, fallback) => values.has(key) ? values.get(key) : fallback,
    GM_setValue: (key, value) => values.set(key, value),
    GM_deleteValue: key => values.delete(key),
    GM_openInTab: url => opened.push(url),
    GM_registerMenuCommand: (label, fn) => { menu.set(++menuId, { label, fn }); return menuId; },
    GM_unregisterMenuCommand: id => menu.delete(id)
  });
  vm.runInContext(source, context, { filename: file });
  return {
    w, values, opened, navigated,
    labels: () => [...menu.values()].map(item => item.label),
    choose: label => [...menu.values()].find(item => item.label.startsWith(label)).fn(),
    playMse() {
      const source = new w.MediaSource();
      source.addSourceBuffer('video/mp4');
      const src = w.URL.createObjectURL(source);
      mediaEvents.playing({ target: { nodeType: 1, tagName: 'VIDEO', src, duration: 60 } });
    },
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

function runHook(action, link, ...expected) {
  execFileSync('luajit', ['_tests/handlers.lua', 'windows', action, link, ...expected], { cwd: root, stdio: 'inherit' });
}

test('download hands yt-dlp the stream, the page as Referer and the title as file name', async () => {
  const f = fixture({ title: 'Tập 1: 100%' });
  await f.detect('https://cdn.example/index.m3u8');
  await f.find('download-btn')[0].on.click();
  assert.equal(f.opened.length, 0);
  runHook('ytdl', f.navigated[0], 'https://cdn.example/index.m3u8', 'https://example.org/x', 'Tập 1_ 100_ [%(id)s].%(ext)s');
});

test('a Media Source row plays and downloads the page it was found on', () => {
  const f = fixture({ page: 'https://example.org/watch?v=1' });
  f.playMse();
  const page = 'https://example.org/watch?v=1';
  runHook('play', f.find('mpv-btn')[0].href, page, page);
  f.find('download-btn')[0].on.click();
  runHook('ytdl', f.navigated[0], page, page);
});

test('the menu switches HLS downloads to the web page and back', async () => {
  const f = fixture({ title: 'A' });
  await f.detect('https://cdn.example/a.m3u8');
  f.choose('Download HLS with: yt-dlp');
  await f.find('download-btn')[0].on.click();
  assert.match(f.opened[0], /^https:\/\/tools\.thatwind\.com\//);
  assert.equal(f.navigated.length, 0);
  f.choose('Download HLS with: tools.thatwind.com');
  await f.find('download-btn')[0].on.click();
  assert.equal(f.navigated.length, 1);
});

test('turning a site off hides the panel now and leaves the page alone from the next load', async () => {
  const values = new Map([['disabled-sites', '["other.example"]']]);
  const f = fixture({ values });
  await f.detect('https://cdn.example/a.m3u8');
  f.choose('Turn off for example.org');
  assert.equal(f.root.style.display, 'none');
  await f.detect('https://cdn.example/b.m3u8');
  assert.equal(f.find('m3u8-item').length, 1);
  assert.deepEqual(JSON.parse(values.get('disabled-sites')), ['other.example', 'example.org']);

  const next = fixture({ values });
  await next.detect('https://cdn.example/a.m3u8');
  assert.equal(next.find('m3u8-item').length, 0);
  // A player frame on another host goes quiet with the page around it.
  const frame = fixture({ values, page: 'https://player.example/1', top: {}, referrer: 'https://example.org/' });
  await frame.detect('https://cdn.example/a.m3u8');
  assert.equal(frame.find('m3u8-item').length, 0);
  assert.deepEqual(frame.labels(), []);
  next.choose('Turn on for example.org');
  assert.deepEqual(JSON.parse(values.get('disabled-sites')), ['other.example']);
});

test('a DASH manifest is still listed when Trusted Types refuses the parser', async () => {
  const f = fixture();
  await f.detect('https://cdn.example/a.mpd', '<MPD type="static"></MPD>');
  assert.equal(f.find('m3u8-item').length, 1);
});

test('an iframe waits for a title that arrives after the message announcing it', async () => {
  const top = {};
  const f = fixture({ top, values: new Map([['downloader', 'web']]) });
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
