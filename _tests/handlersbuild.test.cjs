const { test } = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../tools/handlers-helper/build.cjs');

test('Handlers Helper build: each edition gets its own blocks and the shared code', () => {
  const source = 'a\n//#if windows\nw\n//#else\nm\n//#endif\nb\n//#if macos\nn\n//#endif\n';
  assert.equal(build(source, 'windows'), 'a\nw\nb\n');
  assert.equal(build(source, 'macos'), 'a\nm\nb\nn\n');
});

test('Handlers Helper build: a broken block stops the build', () => {
  for (const source of [
    '//#if windows\na', '//#endif', '//#else', '//#if linux\n//#endif', '//#iff macos',
    '//#if macos\n//#if windows\n//#endif\n//#endif', '//#if macos\n//#else\n//#else\n//#endif'
  ]) assert.throws(() => build(source, 'windows'), /source\.js:\d+/, source);
});
