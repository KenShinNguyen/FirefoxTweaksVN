// Kiểm tra metadata của userscript. Chạy: node tools/check-userscripts.cjs [commit gốc]
// Có commit gốc thì kiểm tra thêm: script đã sửa phải tăng @version, nếu không máy người dùng
// sẽ không bao giờ nhận bản mới.
const { readFileSync, readdirSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const RAW = 'https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/';
const REQUIRED = ['name', 'namespace', 'version', 'description'];
// Script không tự cập nhật từ repo này, kèm lý do.
const OTHER_SOURCE = {
  'skipads.user.js': 'bản sao của Greasy Fork, cập nhật từ đó',
  'youtubejsenginetamer.user.js': 'cố ý không khai báo nguồn cập nhật, xem đầu tệp'
};

function parseMeta(source) {
  const block = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
  if (!block) return null;
  const meta = {};
  for (const [, key, value] of block[1].matchAll(/^[ \t]*\/\/[ \t]*@(\S+)(?:[ \t]+(.*))?$/gm)) {
    (meta[key] ??= []).push((value ?? '').trim());
  }
  return meta;
}

// So từng cụm số, nên 0.42.25-vn2 mới hơn 0.42.25-vn1 và 1.10 mới hơn 1.9.
function isNewer(next, previous) {
  const [a, b] = [next, previous].map(version => (version.match(/\d+/g) ?? []).map(Number));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff > 0;
  }
  return false;
}

function checkMeta(file, source) {
  const meta = parseMeta(source);
  if (!meta) return ['thiếu khối ==UserScript=='];
  const errors = REQUIRED.filter(key => !meta[key]?.[0]).map(key => `thiếu @${key}`);
  if (!Object.hasOwn(OTHER_SOURCE, file)) {
    const expected = RAW + encodeURIComponent(file);
    for (const key of ['downloadURL', 'updateURL']) {
      if (meta[key]?.[0] !== expected) errors.push(`@${key} phải là ${expected}`);
    }
  }
  return errors;
}

// previous là null khi script chưa có ở commit gốc.
function checkVersion(source, previous) {
  if (previous === null || source === previous) return [];
  const [now, before] = [source, previous].map(text => parseMeta(text)?.version?.[0] ?? '');
  return isNewer(now, before) ? [] : [`đã sửa nhưng @version chưa tăng (${before} → ${now})`];
}

function readAt(base, path) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  return git('ls-tree', '--name-only', base, '--', path) ? git('show', `${base}:${path}`) : null;
}

function main(base) {
  let failed = false;
  for (const file of readdirSync(join(ROOT, 'userscript')).filter(name => name.endsWith('.user.js'))) {
    const source = readFileSync(join(ROOT, 'userscript', file), 'utf8');
    const errors = checkMeta(file, source);
    if (base) errors.push(...checkVersion(source, readAt(base, `userscript/${file}`)));
    for (const error of errors) console.error(`${file}: ${error}`);
    failed ||= errors.length > 0;
  }
  if (failed) process.exitCode = 1;
  else console.log('Metadata userscript hợp lệ.');
}

module.exports = { checkMeta, checkVersion, isNewer };
if (require.main === module) main(process.argv[2]);
