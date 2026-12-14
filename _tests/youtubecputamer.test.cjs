const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const source = readFileSync(require('node:path').join(__dirname, '../userscript/youtubecputamer.user.js'), 'utf8');

function setup() {
  let next = 0;
  const timers = new Map(), frames = new Map(), errors = [];
  const events = {};
  const schedule = repeat => (fn, delay, ...args) => {
    timers.set(++next, { fn, delay, args, repeat });
    return next;
  };
  const w = {
    setInterval: schedule(true), setTimeout: schedule(false),
    clearInterval: id => timers.delete(id), clearTimeout: id => timers.delete(id),
    requestAnimationFrame(fn) { frames.set(++next, fn); return next; },
    cancelAnimationFrame: id => frames.delete(id), reportError: e => errors.push(e)
  };
  w.top = w;
  const doc = { hidden: false, addEventListener(k, fn) { events[k] = fn; } };
  class Media {}
  const target = new Media();
  const install = () => vm.runInNewContext(source, { window: w, document: doc, HTMLMediaElement: Media });
  install();
  const tick = id => {
    const t = timers.get(id);
    if (!t.repeat) timers.delete(id);
    t.fn.apply(w, t.args);
  };
  return { w, timers, frames, tick, install, errors, doc,
    emit: k => events[k]({ target }), paint: () => frames.values().next().value() };
}

test('idle and long timers need no extra wakeups, injection is idempotent', () => {
  const f = setup();
  const set = f.w.setTimeout;
  f.install();
  assert.equal(f.w.setTimeout, set);
  assert.equal(f.timers.size, 0);
  let n = 0;
  f.tick(set(() => n++));
  f.emit('timeupdate');
  f.tick(set(() => n++, 1000));
  assert.equal(n, 2);
  assert.equal(f.frames.size, 0);
});

test('coalesces ticks and preserves callback receiver and arguments', () => {
  const f = setup();
  f.emit('timeupdate');
  const seen = [];
  const id = f.w.setInterval(function (...args) { seen.push([this === f.w, ...args]); }, 1, 7, 'a');
  for (let i = 0; i < 100; i++) f.tick(id);
  assert.equal(f.frames.size, 1);
  assert.equal(f.timers.size, 2);
  assert.equal(seen.length, 0);
  f.paint();
  assert.deepEqual(seen, [[true, 7, 'a']]);
  assert.equal(f.timers.size, 1);
});

test('both clear APIs cancel pending work and the native interval', () => {
  for (const clear of ['clearTimeout', 'clearInterval']) {
    const f = setup();
    f.emit('timeupdate');
    const id = f.w.setInterval(assert.fail, 1);
    f.tick(id);
    f.w[clear](String(id));
    assert.equal(f.timers.size + f.frames.size, 0);
  }
});

test('cancellation during dispatch and a thrown callback do not lose later jobs', () => {
  const f = setup();
  f.emit('timeupdate');
  const seen = [];
  f.tick(f.w.setTimeout(() => { f.w.clearInterval(id); throw Error('expected'); }));
  const id = f.w.setTimeout(() => seen.push(1));
  f.tick(id);
  f.tick(f.w.setTimeout(() => seen.push(2)));
  f.paint();
  assert.deepEqual(seen, [2]);
  assert.equal(f.errors.length, 1);
});

for (const signal of ['visibilitychange', 'pause', 'ended', 'emptied', 'fallback']) {
  test(signal + ' drains pending callbacks exactly once', () => {
    const f = setup();
    f.emit('timeupdate');
    let n = 0;
    f.tick(f.w.setTimeout(() => n++));
    if (signal === 'fallback') f.tick(f.timers.keys().next().value);
    else {
      f.doc.hidden = signal === 'visibilitychange';
      f.emit(signal);
      f.tick(f.w.setTimeout(() => n++));
    }
    assert.equal(n, signal === 'fallback' ? 1 : 2);
    assert.equal(f.timers.size + f.frames.size, 0);
  });
}
