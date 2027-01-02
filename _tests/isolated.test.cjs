// Trên trang có CSP chặt, trình quản lý userscript ở Firefox chạy script trong vùng cách ly. Hàm tạo
// ở đó mà gán thẳng cho trang sẽ làm trang hỏng ngay lần gọi đầu, nên phải thử đúng ngữ cảnh này.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { available, launch } = require('./firefox.cjs');

const skip = !process.env.CI && !available() && 'cần geckodriver và Firefox';
const read = file => readFileSync(join(__dirname, '../userscript', file), 'utf8');
const PLAYLIST = '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\na.ts\n#EXT-X-ENDLIST\n';

// Những gì một trang video thường làm, kể cả các lỗi trang phải bắt được đúng kiểu.
const PAGE = `<!doctype html><title>t</title><body><video id="v"></video><script>
  window.out = {}; window.seen = [];
  document.addEventListener('visibilitychange', () => seen.push('visibilitychange'));
  window.addEventListener('blur', () => seen.push('blur'));
  const attempt = async (name, work) => { try { out[name] = await work(); } catch (e) { out[name] = 'FAIL ' + e; } };
  const failure = work => { try { work(); return 'no error'; } catch (e) { return e.name + ' ' + (e instanceof DOMException); } };
  (async () => {
    await attempt('text', async () => { const p = (await fetch('/1.m3u8')).text(); return p instanceof Promise && (await p).length; });
    await attempt('buffer', async () => { const b = await (await fetch('/2.m3u8')).arrayBuffer(); return b instanceof ArrayBuffer && new Uint8Array(b).length; });
    await attempt('blob', async () => (await (await fetch('/3.m3u8')).blob()).size);
    await attempt('bodyReadTwice', async () => { const r = await fetch('/1.m3u8'); await r.text(); return r.text().catch(e => e instanceof TypeError); });
    for (const type of ['', 'arraybuffer', 'blob']) await attempt('xhr ' + type, () => new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(); x.open('GET', '/x' + type + '.m3u8'); x.responseType = type;
      x.onload = () => resolve(x.response.byteLength || x.response.size || x.response.length); x.onerror = reject; x.send();
    }));
    await attempt('xhr document', () => new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(); x.open('GET', '/d.mpd'); x.responseType = 'document';
      x.onload = () => resolve(x.response.documentElement.localName); x.onerror = reject; x.send();
    }));
    await attempt('xhrBadMethod', () => failure(() => new XMLHttpRequest().open('BAD METHOD', '/')));
    await attempt('mse', () => new Promise(resolve => {
      const source = new MediaSource(); v.src = URL.createObjectURL(source);
      source.onsourceopen = () => {
        const bad = failure(() => source.addSourceBuffer('video/none'));
        resolve([source.addSourceBuffer('video/webm; codecs="vp9"') instanceof SourceBuffer, bad].join());
        v.dispatchEvent(new Event('canplay'));
      };
    }));
    await attempt('objectUrl', () => { const u = URL.createObjectURL(new Blob(['x'])); URL.revokeObjectURL(u); return u.startsWith('blob:'); });
    out.done = true;
  })();
</script>`;
const EXPECTED = {
  text: PLAYLIST.length, buffer: PLAYLIST.length, blob: PLAYLIST.length, bodyReadTwice: true,
  'xhr ': PLAYLIST.length, 'xhr arraybuffer': PLAYLIST.length, 'xhr blob': PLAYLIST.length, 'xhr document': 'MPD',
  xhrBadMethod: 'SyntaxError true', mse: 'true,NotSupportedError true', objectUrl: true, done: true
};

const stub = (values = {}) => `
  const unsafeWindow = window.wrappedJSObject, store = ${JSON.stringify(values)};
  const GM_getValue = (key, fallback) => key in store ? store[key] : fallback;
  const GM_setValue = (key, value) => { store[key] = value; };
  const GM_deleteValue = key => { delete store[key]; };
  const GM_registerMenuCommand = () => 1, GM_unregisterMenuCommand = () => {}, GM_addValueChangeListener = () => {};
  const GM_addStyle = () => {}, GM_openInTab = () => {};
  const GM_xmlhttpRequest = details => setTimeout(() => details.onload({
    status: 200, responseHeaders: 'content-type: text/plain\\r\\nx-proxied: yes\\r\\n', response: new TextEncoder().encode('#EXTM3U').buffer
  }));
`;

let browser, server, base;

before(async () => {
  if (skip) return;
  server = http.createServer((request, response) => {
    if (request.url === '/denied.m3u8') return response.writeHead(403).end();
    const playlist = request.url.endsWith('.m3u8');
    if (request.url === '/d.mpd') {
      response.setHeader('content-type', 'application/xml');
      return response.end('<MPD type="static" mediaPresentationDuration="PT60S"/>');
    }
    response.setHeader('content-type', playlist ? 'application/vnd.apple.mpegurl' : 'text/html; charset=utf-8');
    response.end(playlist ? PLAYLIST : PAGE);
  });
  await new Promise(done => server.listen(0, done));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function visit(script, check) {
  const uninstall = script && await browser.installIsolated(script);
  try {
    await browser.open(base + '/');
    await browser.until(() => window.out.done);
    assert.deepEqual(await browser.run(() => JSON.parse(JSON.stringify(window.out))), EXPECTED);
    await check?.();
  } finally {
    await uninstall?.();
  }
}

test('trang thử tự nó chạy đúng khi không có script nào', { skip }, () => visit(null));

test('m3u8 trong vùng cách ly: trang chạy như thường và vẫn tìm ra link', { skip }, () =>
  visit(stub() + read('m3u8.user.js'), async () => {
    const rows = await browser.until(() => {
      const host = [...document.querySelectorAll('div')].find(el => el.shadowRoot);
      const items = [...host?.shadowRoot.querySelectorAll('.m3u8-item') ?? []].map(el => el.firstChild.textContent + ' ' + el.dataset.url);
      return items.length >= 8 && items;
    });
    const files = rows.filter(row => row.startsWith('m3u8')).map(row => row.split('/').pop()).sort();
    assert.deepEqual(files, ['1.m3u8', '2.m3u8', '3.m3u8', 'x.m3u8', 'xarraybuffer.m3u8', 'xblob.m3u8']);
    assert.equal(rows.filter(row => row.startsWith('mse')).length, 1);
    assert.equal(rows.filter(row => row.startsWith('mpd') && row.endsWith('/d.mpd')).length, 1);
  }));

test('m3u8 trong vùng cách ly: trang tải của thatwind nhận được dữ liệu qua proxy', { skip }, () => {
  // Cho phần dành riêng cho trang đó chạy trên máy chủ thử.
  const source = read('m3u8.user.js');
  const condition = /location\.origin === "https:\/\/tools\.thatwind\.com" && .*?\.test\(location\.pathname\)/;
  assert.match(source, condition);
  return visit(stub() + source.replace(condition, 'true'), async () => {
    await browser.run(() => {
      const script = document.createElement('script');
      script.textContent = `(async () => {
        const r = await fetch('/denied.m3u8');
        const direct = await (await fetch('/1.m3u8')).text();
        const error = await fetch('/denied.m3u8', {}).catch(e => e instanceof Error && e.message);
        window.proxied = [r instanceof Response, r.status, r.headers.get('x-proxied'), await r.text(), direct.length, error].join();
      })().catch(e => { window.proxied = 'FAIL ' + e; });`;
      document.body.append(script);
    });
    assert.equal(await browser.until(() => window.proxied), `true,200,yes,#EXTM3U,${PLAYLIST.length},403`);
  });
});

test('Reject serviceWorker trong vùng cách ly: trang chạy như thường và vẫn bị chặn đăng ký', { skip }, () =>
  visit(stub() + read('rejectserviceWorkerAuto.user.js'), async () => {
    await browser.run(() => {
      const script = document.createElement('script');
      script.textContent = `navigator.serviceWorker.register('/sw.js').then(() => 'registered', e => e.name + ' ' + (e instanceof DOMException)).then(r => { window.sw = r; });`;
      document.body.append(script);
    });
    assert.equal(await browser.until(() => window.sw), 'SecurityError true');
  }));

test('PreventPageVisibility trong vùng cách ly: trang thấy giá trị giả và không nhận sự kiện', { skip }, () =>
  visit(stub({ autoinjectPreventPageVisibilityAuto: '["127.0.0.1"]' }) + read('disablepagevisibilityauto.user.js'), async () => {
    await browser.run(() => {
      const script = document.createElement('script');
      script.textContent = `
        seen.length = 0;
        window.dispatchEvent(new Event('blur'));
        document.dispatchEvent(new Event('visibilitychange'));
        window.state = [document.hidden, document.visibilityState, document.hasFocus(),
          ['hidden', 'visibilityState', 'hasFocus'].every(key => Object.hasOwn(document, key)), seen.length].join();`;
      document.body.append(script);
    });
    assert.equal(await browser.run(() => window.state), 'false,visible,true,true,0');
  }));
