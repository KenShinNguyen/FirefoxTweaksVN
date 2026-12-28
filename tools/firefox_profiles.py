"""Build, validate and discover Firefox presets. Never evaluate JavaScript."""
import argparse
import configparser
import json
import os
from pathlib import Path
import re
import sys

PRESETS = ('balanced', 'performance', 'privacy', 'low-memory')
ROOT = Path(__file__).resolve().parents[1]
INTEGER = {
    'browser.cache.memory.capacity', 'browser.sessionhistory.max_total_viewers',
    'media.memory_cache_max_size', 'image.mem.decode_bytes_at_a_time',
    'gfx.content.skia-font-cache-size',
}
BOOLEAN = {
    'network.protocol-handler.external.mpv', 'browser.ctrlTab.sortByRecentlyUsed',
    'browser.sessionstore.restore_pinned_tabs_on_demand', 'media.hardware-video-decoding.enabled',
    'browser.cache.memory.enable', 'privacy.globalprivacycontrol.enabled',
    'privacy.userContext.enabled', 'privacy.userContext.ui.enabled',
    'datareporting.healthreport.uploadEnabled', 'browser.search.suggest.enabled',
    'network.dns.disablePrefetch', 'network.prefetch-next', 'network.predictor.enabled',
    'browser.tabs.unloadOnLowMemory',
}
PREF = re.compile(r'\s*user_pref\s*\(\s*("(?:[^"\\]|\\.)*")\s*,\s*(.*?)\s*\)\s*;\s*$')


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('Duplicate key: ' + key)
        result[key] = value
    return result


def validate(key, value):
    if type(value) not in (bool, str, int) or (type(value) is int and not -2**31 <= value < 2**31):
        raise ValueError('Unsupported Firefox preference: ' + key)
    if (key in BOOLEAN and type(value) is not bool) or (key in INTEGER and type(value) is not int):
        raise ValueError('Wrong preference type: ' + key)


def load(root=ROOT):
    data = json.loads((root / 'firefox/presets.json').read_bytes(), object_pairs_hook=unique)
    if set(data['presets']) != set(PRESETS):
        raise ValueError('Expected four Firefox presets')
    profiles = {}
    for name, modules in data['presets'].items():
        prefs = unique((k, v) for module in modules for k, v in data['modules'][module].items())
        for key, value in prefs.items():
            if key not in INTEGER | BOOLEAN:
                raise ValueError('Unknown preset preference: ' + key)
            validate(key, value)
        if prefs.get('network.protocol-handler.external.mpv') is not True:
            raise ValueError('Missing mpv:// integration')
        if 'browser.cache.memory.capacity' in prefs and not prefs.get('browser.cache.memory.enable'):
            raise ValueError('RAM cache capacity requires RAM cache')
        profiles[name] = prefs
    return profiles


def parse(data, *, allow_duplicates=False):
    # Strip JS comments while preserving quoted strings, including https://.
    text = data.decode('utf-8-sig')
    token = re.compile(r'"(?:[^"\\]|\\.)*"|//[^\n]*|/\*.*?\*/', re.S)
    clean = token.sub(lambda m: m[0] if m[0].startswith('"') else '\n' * m[0].count('\n'), text)
    values = {}
    for n, line in enumerate(clean.splitlines(), 1):
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        match = PREF.fullmatch(line)
        if not match:
            raise ValueError(f'Unsupported user.js syntax at line {n}')
        key, value = map(json.loads, match.groups())
        validate(key, value)
        if not allow_duplicates and key in values:
            raise ValueError(f'Duplicate preference at line {n}: {key}')
        values[key] = value
    return values


def render(name, values):
    lines = [f'// FirefoxTweaksVN 2.0 | {name}']
    for key, value in sorted(values.items()):
        lines.append(f'user_pref({json.dumps(key)}, {json.dumps(value)});')
    return ('\n'.join(lines) + '\n').encode()


def discover(ini=None):
    if ini is None:
        if sys.platform == 'darwin':
            directories = [Path.home() / 'Library/Application Support/Firefox']
        elif os.name == 'nt':
            directories = [Path(os.environ['APPDATA']) / 'Mozilla/Firefox']
        else:
            directories = [Path.home() / d for d in (
                '.mozilla/firefox', '.config/mozilla/firefox', 'snap/firefox/common/.mozilla/firefox',
                '.var/app/org.mozilla.firefox/.mozilla/firefox')]
        files = [d / 'profiles.ini' for d in directories]
    else:
        files = [ini.expanduser().absolute()]
    for path in files:
        if not path.is_file():
            continue
        parser = configparser.ConfigParser(interpolation=None)
        try:
            with path.open(encoding='utf-8-sig') as source:
                parser.read_file(source)
        except configparser.Error as exc:
            raise ValueError(f'Invalid profiles.ini: {path}') from exc
        for section in parser.sections():
            if not re.fullmatch('Profile[0-9]+', section):
                continue
            item = parser[section]
            if not item.get('Path'):
                continue
            profile = Path(item['Path'])
            if item.getboolean('IsRelative', fallback=True):
                profile = path.parent / profile
            if profile.is_absolute() and profile.is_dir():
                yield item.get('Name', section), profile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('list').add_argument('--ini', type=Path)
    commands.add_parser('validate').add_argument('file', type=Path, nargs='?')
    build = commands.add_parser('build')
    build.add_argument('preset', choices=PRESETS)
    build.add_argument('output', type=Path)
    args = parser.parse_args()
    profiles = load()
    if args.action == 'list':
        for name, path in discover(args.ini):
            print(name, path, sep='\t')
    elif args.action == 'validate':
        source = args.file or ROOT / 'user.js'
        if args.file or source.exists() or not (ROOT.parent / 'manifest.json').is_file():
            print(len(parse(source.read_bytes())), 'active preferences checked')
        for name, values in profiles.items():
            print(name, len(parse(render(name, values))))
    else:
        with args.output.open('xb') as f:
            f.write(render(args.preset, profiles[args.preset]))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        sys.exit(f'Error: {exc}')
