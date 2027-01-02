const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const source = readFileSync(require('node:path').join(__dirname, '../userscript/lazyloadfier.user.js'), 'utf8');

function setup() {
  let mutated, intersected;
  const observed = new Set();
  vm.runInNewContext(source, {
    document: {}, Node: { ELEMENT_NODE: 1 },
    MutationObserver: class { constructor(fn) { mutated = fn; } observe() {} },
    IntersectionObserver: class {
      constructor(fn) { intersected = fn; }
      observe(el) { observed.add(el); }
      unobserve(el) { observed.delete(el); }
    }
  });
  return {
    observed,
    add: (...addedNodes) => mutated([{ addedNodes }]),
    near: (target, isIntersecting = true) => intersected([{ target, isIntersecting }])
  };
}

function element(localName, attributes = {}, props = {}) {
  const attrs = new Map(Object.entries(attributes));
  return {
    nodeType: 1, localName, paused: true, readyState: 0, autoplay: false, attrs, ...props,
    matches: selector => selector.split(', ').includes(localName),
    hasAttribute: name => attrs.has(name), getAttribute: name => attrs.get(name) ?? null,
    setAttribute: (name, value) => attrs.set(name, value), removeAttribute: name => attrs.delete(name),
    set loading(value) { attrs.set('loading', value); }
  };
}

test('images wait for the browser to want them, unless the page said otherwise', () => {
  const f = setup();
  const plain = element('img', { src: '/a' });
  const eager = element('img', { loading: 'eager' });
  const important = element('img', { fetchpriority: 'high' });
  const nested = element('img');
  f.add(plain, eager, important, { nodeType: 3 },
    { nodeType: 1, matches: () => false, firstElementChild: nested, querySelectorAll: () => [nested] });
  assert.deepEqual([plain, eager, important, nested].map(img => img.attrs.get('loading') ?? null),
    ['lazy', 'eager', null, 'lazy']);
  assert.equal(plain.attrs.get('src'), '/a');
});

test('media loads once near the view, with the preload value the page gave it', () => {
  const f = setup();
  const video = element('video'), audio = element('audio', { preload: 'auto' });
  f.add(video, audio);
  f.near(video, false);
  assert.equal(video.attrs.get('preload'), 'none');
  f.near(video);
  f.near(audio);
  assert.equal(video.attrs.has('preload'), false);
  assert.equal(audio.attrs.get('preload'), 'auto');
  assert.equal(f.observed.size, 0);
});

test('media that plays, has data, or is managed by the page is left alone', () => {
  const f = setup();
  const left = [element('video', {}, { autoplay: true }), element('video', {}, { paused: false }),
    element('video', {}, { readyState: 1 }), element('video', { preload: 'none' })];
  f.add(...left, element('iframe', { src: '/f' }));
  assert.equal(f.observed.size, 0);
  const video = element('video');
  f.add(video);
  video.setAttribute('preload', 'metadata'); // The page's own later choice stays.
  f.near(video);
  assert.equal(video.attrs.get('preload'), 'metadata');
});
