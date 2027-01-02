// Chạy maximizevideo.user.js trong Firefox thật: gần như mọi việc script làm đều là bố cục trang.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { available, launch } = require('./firefox.cjs');

const source = readFileSync(join(__dirname, '../userscript/maximizevideo.user.js'), 'utf8');
// Trên CI thiếu Firefox là lỗi, không được lặng lẽ bỏ qua.
const skip = !process.env.CI && !available() && 'cần geckodriver và Firefox';

// Kho GM_* nằm ở localStorage để giữ được qua lần tải lại, như trình quản lý userscript.
const STUB = `
  const menu = window.gmMenu = new Map(); let id = 0;
  const GM_getValue = (k, d) => JSON.parse(localStorage.getItem(k)) ?? d;
  const GM_setValue = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const GM_registerMenuCommand = (label, fn) => { menu.set(++id, { label, fn }); return id; };
  const GM_unregisterMenuCommand = key => menu.delete(key);
  const GM_addValueChangeListener = () => {};
`;
const VIDEO = 'style="display:block;width:640px;height:360px;background:#123"';
const PAGES = {
  '/plain': `<input id="text"><div id="wrap" style="width:640px"><video id="v" ${VIDEO}></video></div>`,
  '/small': '<video id="v" style="display:block;width:200px;height:120px"></video>',
  '/transform': `<div style="transform:translate(40px,40px);width:700px;overflow:hidden"><video id="v" ${VIDEO}></video></div>
    <div style="position:fixed;inset:auto 0 0 0;height:80px;z-index:2147483647;background:red">banner</div>`,
  '/shadow': '<div id="host"></div>',
  '/overlay': `<div style="position:relative;width:640px;height:360px"><video id="v" ${VIDEO}></video>
    <div id="cover" style="position:absolute;inset:0"></div></div>`,
  '/inner': `<style>body{margin:0}video{display:block;width:100vw;height:100vh;background:#123}</style><video id="v"></video>`,
  '/outer': '<iframe id="f" src="http://localhost:PORT/inner" style="width:640px;height:360px;border:0"></iframe>'
};

let browser, server, port;

before(async () => {
  if (skip) return;
  server = http.createServer((request, response) => {
    // Chặn innerHTML trên mọi trang thử, như trang bật Trusted Types.
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'content-security-policy': "require-trusted-types-for 'script'"
    });
    const body = (PAGES[request.url] ?? '').replace('PORT', port);
    const shadow = request.url === '/shadow'
      ? `<script>{const v = document.createElement('video'); v.id = 'v'; v.style = ${JSON.stringify(VIDEO.slice(7, -1))};
          document.getElementById('host').attachShadow({ mode: 'open' }).append(v);}</script>` : '';
    response.end(`<!doctype html><title>t</title><body>${body}${shadow}<script>{${STUB}${source}}</script>`);
  });
  await new Promise(done => server.listen(0, done));
  port = server.address().port;
  browser = await launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page, settings) {
  await browser.open(`http://127.0.0.1:${port}${page}`);
  await browser.run(value => {
    localStorage.clear();
    if (value) localStorage.setItem('settings', JSON.stringify(value));
  }, settings ?? null);
  // Chuột còn ở chỗ của test trước sẽ làm script nhận ra video trước khi test kịp bắt đầu.
  await browser.hover(1000, 600);
  await browser.open(`http://127.0.0.1:${port}${page}`);
}

const shown = id => browser.run(id => !!document.getElementById(id)?.hasAttribute('data-on'), id);
const isLocked = () => document.documentElement.hasAttribute('data-mvi-lock');
// Video phủ kín cửa sổ và là thứ nằm trên cùng ở giữa và ở sát đáy.
const covers = () => {
  const host = document.getElementById('host');
  const root = host ? host.shadowRoot : document;
  const el = root.getElementById('v') ?? document.getElementById('f');
  const r = el.getBoundingClientRect();
  const top = y => {
    const hit = root.elementFromPoint(innerWidth / 2, y);
    return hit === el || el.parentElement?.closest('[data-mvi-player]')?.contains(hit);
  };
  return Math.abs(r.width - innerWidth) < 3 && Math.abs(r.height - innerHeight) < 3 && !!top(innerHeight / 2) && !!top(innerHeight - 20);
};
const leftovers = () => document.querySelectorAll('[data-mvi-lock],[data-mvi-player],[data-mvi-parent],[data-mvi-fill],video[popover]').length;
const choose = label => browser.run(label => {
  [...window.gmMenu.values()].find(item => item.label.includes(label)).fn();
}, label);

test('nút hiện khi rê chuột, bấm thì video phủ kín cửa sổ, ESC trả lại như cũ', { skip }, async () => {
  await open('/plain');
  const size = () => browser.run(() => { const r = document.getElementById('v').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const original = await size();
  await browser.hover(300, 200);
  assert.equal(await shown('mviMax'), true);
  const at = await browser.run(() => { const r = document.getElementById('mviMax').getBoundingClientRect(); return [r.x + 10, r.y + 10]; });
  await browser.click(...at);
  await browser.until(covers);
  assert.equal(await browser.run(() => document.getElementById('v').controls), true);
  await browser.press('Escape');
  assert.equal(await browser.run(leftovers), 0);
  assert.deepEqual(await size(), original);
  assert.equal(await browser.run(() => document.getElementById('v').controls), false);
});

test('phím tắt bật rồi tắt, không cần rê chuột, và im lặng khi đang gõ chữ', { skip }, async () => {
  await open('/plain');
  await browser.run(() => document.getElementById('text').focus());
  await browser.press('Shift', 'F2');
  assert.equal(await browser.run(isLocked), false);
  await browser.run(() => document.getElementById('text').blur());
  await browser.press('Shift', 'F2');
  await browser.until(covers);
  await browser.press('Shift', 'F2');
  assert.equal(await browser.run(leftovers), 0);
});

test('video nhỏ hơn ngưỡng thì bỏ qua', { skip }, async () => {
  await open('/small');
  await browser.hover(100, 60);
  assert.equal(await shown('mviMax'), false);
  await browser.press('Shift', 'F2');
  assert.equal(await browser.run(isLocked), false);
});

test('vẫn phủ kín khi khung cha có transform và trang có thanh đè trên cùng', { skip }, async () => {
  await open('/transform');
  await browser.press('Shift', 'F2');
  await browser.until(covers);
  await browser.press('Escape');
  assert.equal(await browser.run(leftovers), 0);
});

test('nhận ra video nằm dưới lớp phủ của trang', { skip }, async () => {
  await open('/overlay');
  await browser.hover(300, 200);
  assert.equal(await shown('mviMax'), true);
  await browser.press('Shift', 'F2');
  await browser.until(covers);
});

test('nhận ra video trong Shadow DOM', { skip }, async () => {
  await open('/shadow');
  await browser.press('Shift', 'F2');
  await browser.until(covers);
  await browser.press('Escape');
  assert.equal(await browser.run(() => document.getElementById('host').shadowRoot.querySelectorAll('[data-mvi-player]').length), 0);
});

test('trang gỡ trình phát khi đang phóng to thì tự thoát', { skip }, async () => {
  await open('/plain');
  await browser.press('Shift', 'F2');
  await browser.until(covers);
  await browser.run(() => document.getElementById('wrap').remove());
  await browser.until(() => !document.documentElement.hasAttribute('data-mvi-lock'));
});

test('video trong iframe khác tên miền phóng to cả ở trang ngoài, và thoát cả hai', { skip }, async () => {
  await open('/outer');
  await browser.click(300, 200);
  await browser.inFrame('#f', () => browser.press('Shift', 'F2'));
  await browser.until(covers);
  assert.equal(await browser.inFrame('#f', () => browser.run(isLocked)), true);
  await browser.inFrame('#f', () => browser.press('Escape'));
  await browser.until(() => !document.documentElement.hasAttribute('data-mvi-lock'));
  assert.equal(await browser.inFrame('#f', () => browser.run(isLocked)), false);
});

test('iframe tự gửi lệnh mà người dùng chưa bấm gì thì bị bỏ qua', { skip }, async () => {
  await open('/outer');
  await browser.inFrame('#f', () => browser.run(() => { parent.postMessage('parentFull', '*'); }));
  await new Promise(done => setTimeout(done, 200));
  assert.equal(await browser.run(isLocked), false);
});

test('tắt trên một trang thì tắt cả iframe trong trang đó, bật lại thì chạy lại', { skip }, async () => {
  await open('/outer');
  await choose('Tắt trên trang này');
  assert.deepEqual(await browser.run(() => JSON.parse(localStorage.getItem('settings')).disabledSites), ['127.0.0.1']);
  // localhost có kho riêng: chép cài đặt sang, như trình quản lý userscript dùng chung một kho.
  await browser.inFrame('#f', () => browser.run(() => {
    localStorage.setItem('settings', JSON.stringify({ disabledSites: ['127.0.0.1'] }));
  }));
  await browser.open(`http://127.0.0.1:${port}/outer`);
  await browser.inFrame('#f', async () => {
    await browser.press('Shift', 'F2');
    const locked = await browser.run(isLocked);
    await browser.run(() => localStorage.clear());
    assert.equal(locked, false);
  });
  await choose('Bật lại trên trang này');
  assert.deepEqual(await browser.run(() => JSON.parse(localStorage.getItem('settings')).disabledSites), []);
});

test('bảng cài đặt: đổi phím, báo trùng phím, lưu và dùng được ngay', { skip }, async () => {
  await open('/plain');
  await choose('Cài đặt');
  const inPanel = (fn, ...args) => browser.run(`(...args) => {
    const root = [...document.body.children].find(el => el.shadowRoot?.querySelector('dialog'))?.shadowRoot;
    return (${fn})(root, ...args);
  }`, ...args);
  await inPanel(root => root.getElementById('key-toggle').click());
  await browser.press('F2');
  await inPanel(root => root.querySelector('.save').click());
  assert.match(await inPanel(root => root.querySelector('.err').textContent), /trùng/);
  await inPanel(root => root.getElementById('key-toggle').click());
  await browser.press('g');
  await inPanel(root => {
    root.getElementById('sites').value = 'https://Example.com:8080/a?b\n\n*.test';
    root.querySelector('.save').click();
  });
  assert.equal(await inPanel(root => !root), true);
  const saved = await browser.run(() => JSON.parse(localStorage.getItem('settings')));
  assert.deepEqual(saved.keys.toggle, { code: 'KeyG' });
  assert.deepEqual(saved.disabledSites, ['example.com', '*.test']);
  await browser.press('g');
  await browser.until(covers);
});

test('phím PiP mở PiP, và được nhả cho trang khi trình duyệt không có PiP', { skip }, async () => {
  for (const supported of [true, false]) {
    await open('/plain');
    await browser.run(supported => {
      // Thay hàm thật: Firefox chạy ẩn không có cửa sổ PiP.
      window.opened = window.reached = 0;
      HTMLVideoElement.prototype.requestPictureInPicture = supported ? async () => { window.opened++; } : undefined;
      document.addEventListener('keydown', () => window.reached++);
    }, supported);
    await browser.press('F2');
    assert.deepEqual(await browser.run(() => [window.opened, window.reached]), supported ? [1, 0] : [0, 1]);
  }
});
