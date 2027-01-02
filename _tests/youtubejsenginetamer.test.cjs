// Script này chỉ thử được thật sự trên YouTube. Ở đây chỉ giữ hai điều: nó nạp được mà không làm
// hỏng một trang thường, và các bản vá của fork không mất khi gộp bản mới của tác giả.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { available, launch } = require('./firefox.cjs');

const source = readFileSync(join(__dirname, '../userscript/youtubejsenginetamer.user.js'), 'utf8');
const skip = !process.env.CI && !available() && 'cần geckodriver và Firefox';

test('Engine Tamer: bản vá của fork còn nguyên sau khi gộp', () => {
  const flag = name => source.match(new RegExp(`^  const ${name} = (.*?);`, 'm'))?.[1];
  for (const name of ['FIX_error_many_stack', 'SCRIPTLET_REMOVE_PRUNE_propNeedles', 'MEMORY_RELEASE_MAP_SET_REMOVE_NODE',
    'OVERRIDE_isConnected', 'STRICT_PROP_CHECK', 'DEBUG_FN_INTEGRITY', 'DEBUG_EXPOSE_GLOBALS']) {
    assert.equal(flag(name), 'false', name);
  }
  // Không có nguồn cập nhật, nếu không trình quản lý sẽ ghi đè bằng bản gốc.
  assert.doesNotMatch(source, /^\/\/ @(?:downloadURL|updateURL)/m);
});

test('Engine Tamer: nạp được trong Firefox và trang thường vẫn chạy đúng', { skip }, async () => {
  const server = http.createServer((request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    // Thay cho thư viện trong @require.
    response.end(`<!doctype html><script>
      window.errors = []; window.nativeParse = JSON.parse;
      addEventListener('error', e => errors.push(e.message + ' @' + e.lineno));
      addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
      window.nextBrowserTick = fn => Promise.resolve().then(fn);
    </script><script>${source.replaceAll('</script', '<\\/script')}</script><body>`);
  });
  await new Promise(done => server.listen(0, done));
  const browser = await launch();
  try {
    await browser.open(`http://127.0.0.1:${server.address().port}/`);
    await browser.run(() => {
      requestIdleCallback(deadline => { window.idle = deadline.timeRemaining() > 0; });
      cancelIdleCallback(requestIdleCallback(() => { window.cancelled = false; }));
    });
    await browser.until(() => 'idle' in window);
    const result = await browser.run(() => {
      const parent = document.createElement('p'), child = document.createElement('b');
      const fragment = document.createDocumentFragment();
      fragment.append(document.createComment('giữ chỗ'));
      parent.appendChild(fragment);
      parent.appendChild(child);
      parent.removeChild(child);
      const inherited = [];
      for (const key in {}) inherited.push(key);
      return {
        errors: window.errors, idle: window.idle, cancelled: window.cancelled !== false,
        children: parent.childNodes.length, connected: child.isConnected, inherited,
        // window.JSON: geckodriver chạy lệnh trong ngữ cảnh riêng, có JSON riêng.
        parse: window.JSON.parse === window.nativeParse, debug: Object.keys(window).filter(key => /^(?:show|test)[A-Z]/.test(key))
      };
    });
    assert.deepEqual(result, {
      errors: [], idle: true, cancelled: true, children: 1, connected: false, inherited: [], parse: true, debug: []
    });
  } finally {
    await browser.close();
    server.close();
  }
});
