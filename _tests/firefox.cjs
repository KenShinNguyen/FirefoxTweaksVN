// Điều khiển Firefox thật qua geckodriver, chỉ bằng Node. Máy ảo ubuntu của GitHub có sẵn cả hai.
// Trên máy khác: đặt GECKODRIVER và FIREFOX nếu chúng không nằm trong PATH.
const { spawn, spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const DRIVER = process.env.GECKODRIVER || 'geckodriver';
const KEYS = { Shift: '\uE008', Control: '\uE009', Escape: '\uE00C', F2: '\uE032' };
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';

const available = () => spawnSync(DRIVER, ['--version']).status === 0;

async function launch() {
  // Cổng 0: geckodriver tự chọn cổng trống và in ra.
  const driver = spawn(DRIVER, ['--port', '0', '--websocket-port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const base = await new Promise((resolve, reject) => {
    let log = '';
    const read = chunk => {
      log += chunk;
      const port = log.match(/Listening on 127\.0\.0\.1:(\d+)/)?.[1];
      if (port) resolve(`http://127.0.0.1:${port}/session`);
    };
    driver.stdout.on('data', read);
    driver.stderr.on('data', read);
    driver.on('exit', () => reject(new Error('geckodriver: ' + log)));
    driver.on('error', reject);
  });

  async function request(method, url, body) {
    const response = await fetch(url, {
      method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body)
    });
    const { value } = await response.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  }

  let session;
  const call = (path, body) => request(body ? 'POST' : 'GET', session + path, body);
  try {
    const { sessionId } = await request('POST', base, { capabilities: { alwaysMatch: {
      'moz:firefoxOptions': {
        args: ['-headless', '-width', '1200', '-height', '900'],
        ...(process.env.FIREFOX && { binary: process.env.FIREFOX })
      }
    } } });
    session = `${base}/${sessionId}`;
  } catch (error) {
    driver.kill();
    throw error;
  }

  const run = (fn, ...args) => call('/execute/sync', { script: `return (${fn}).apply(null, arguments)`, args });
  const actions = (type, id, steps, extra) => call('/actions', { actions: [{ type, id, actions: steps, ...extra }] });
  const pointer = steps => actions('pointer', 'mouse', steps, { parameters: { pointerType: 'mouse' } });
  const moveTo = (x, y) => ({ type: 'pointerMove', duration: 0, origin: 'viewport', x: Math.round(x), y: Math.round(y) });

  return {
    run,
    open: url => call('/url', { url }),
    hover: (x, y) => pointer([moveTo(x - 5, y), moveTo(x, y)]),
    click: (x, y) => pointer([moveTo(x, y), { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]),
    press: (...keys) => {
      const values = keys.map(key => KEYS[key] ?? key);
      return actions('key', 'keyboard', [
        ...values.map(value => ({ type: 'keyDown', value })),
        ...values.reverse().map(value => ({ type: 'keyUp', value }))
      ]);
    },
    async inFrame(selector, work) {
      const frame = await call('/element', { using: 'css selector', value: selector });
      await call('/frame', { id: { [ELEMENT]: frame[ELEMENT] } });
      try {
        return await work();
      } finally {
        await call('/frame/parent', {});
      }
    },
    // Chờ tới khi fn trả về giá trị đúng, vì script phản ứng sau sự kiện một nhịp.
    async until(fn, ...args) {
      for (let i = 0; i < 60; i++) {
        const value = await run(fn, ...args);
        if (value) return value;
        await new Promise(done => setTimeout(done, 50));
      }
      throw new Error('Chờ quá lâu: ' + fn);
    },
    // Chạy script trong vùng cách ly của tiện ích, như trình quản lý userscript làm trên trang có CSP
    // chặt. Trả về hàm gỡ tiện ích.
    async installIsolated(script) {
      const dir = mkdtempSync(join(tmpdir(), 'userscript-'));
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify({
        manifest_version: 2, name: 'test', version: '1',
        browser_specific_settings: { gecko: { id: 'userscript@test' } },
        content_scripts: [{ matches: ['*://*/*'], js: ['script.js'], run_at: 'document_start', all_frames: true }]
      }));
      writeFileSync(join(dir, 'script.js'), script);
      const id = await call('/moz/addon/install', { path: dir, temporary: true });
      return async () => {
        await call('/moz/addon/uninstall', { id });
        rmSync(dir, { recursive: true });
      };
    },
    async close() {
      await request('DELETE', session).catch(() => {});
      driver.kill();
    }
  };
}

module.exports = { available, launch };
