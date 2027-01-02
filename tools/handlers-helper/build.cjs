// Sinh hai bản Handlers Helper từ source.js.
//   node tools/handlers-helper/build.cjs           ghi lại hai tệp trong userscript/
//   node tools/handlers-helper/build.cjs --check   báo lỗi nếu hai tệp đó chưa khớp nguồn
//
// Phần riêng của từng bản nằm giữa các dòng "//#if windows" hoặc "//#if macos",
// "//#else" (không bắt buộc) và "//#endif". "windows" là bản cho Windows và Linux.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const EDITIONS = {
  windows: 'Handlers Helper.user.js',
  macos: 'Handlers Helper macOS.user.js'
};

function build(source, edition) {
  const out = [];
  let block = null; // { keep, hasElse, line } của khối đang mở
  source.split('\n').forEach((line, index) => {
    const at = `source.js:${index + 1}: `;
    const directive = line.match(/^\s*\/\/#(.*)$/)?.[1].trim();
    if (directive === undefined) {
      if (!block || block.keep) out.push(line);
    } else if (directive.startsWith('if ')) {
      const name = directive.slice(3).trim();
      if (block) throw new Error(at + 'không lồng //#if');
      if (!Object.hasOwn(EDITIONS, name)) throw new Error(at + 'không có bản "' + name + '"');
      block = { keep: name === edition, hasElse: false, line: index + 1 };
    } else if (directive === 'else' && block && !block.hasElse) {
      block.keep = !block.keep;
      block.hasElse = true;
    } else if (directive === 'endif' && block) {
      block = null;
    } else {
      throw new Error(at + 'sai vị trí hoặc không hiểu: ' + line.trim());
    }
  });
  if (block) throw new Error(`source.js:${block.line}: thiếu //#endif`);
  return out.join('\n');
}

function main(check) {
  const source = readFileSync(join(__dirname, 'source.js'), 'utf8');
  for (const [edition, file] of Object.entries(EDITIONS)) {
    const path = join(__dirname, '../../userscript', file);
    const text = build(source, edition);
    if (!check) {
      writeFileSync(path, text);
    } else if (readFileSync(path, 'utf8') !== text) {
      console.error(`${file}: chưa khớp nguồn. Sửa tools/handlers-helper/source.js rồi chạy node tools/handlers-helper/build.cjs`);
      process.exitCode = 1;
    }
  }
}

module.exports = { build, EDITIONS };
if (require.main === module) main(process.argv.includes('--check'));
