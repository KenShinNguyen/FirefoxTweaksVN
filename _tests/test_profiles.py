import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import firefox_profiles as profiles


class ProfileTests(unittest.TestCase):
    def test_presets(self):
        variants = profiles.load()
        self.assertEqual(set(variants), set(profiles.PRESETS))
        for name, prefs in variants.items():
            self.assertEqual(profiles.parse(profiles.render(name, prefs)), prefs)
            self.assertIs(prefs['network.protocol-handler.external.mpv'], True)
        self.assertLess(variants['low-memory']['browser.cache.memory.capacity'],
                        variants['performance']['browser.cache.memory.capacity'])
        self.assertIs(variants['privacy']['browser.search.suggest.enabled'], False)

    def test_user_js(self):
        legacy = profiles.parse((profiles.ROOT / 'user.js').read_bytes())
        self.assertEqual(legacy['browser.sessionstore.interval'], 60000)
        source = b'/*\ncomment\n*/ user_pref("x", "https://a/*b*/"); // ok\n'
        self.assertEqual(profiles.parse(source), {'x': 'https://a/*b*/'})
        with self.assertRaises(ValueError):
            profiles.parse(source * 2)
        self.assertEqual(profiles.parse(source * 2, allow_duplicates=True), profiles.parse(source))

    def test_reject_invalid_input(self):
        for line in [b'user_pref("browser.cache.memory.enable", 1);',
                     b'user_pref("x", 2147483648);', b'user_pref("x", {});',
                     b'user_pref("x", undefined);', b'run();']:
            with self.subTest(line=line), self.assertRaises(ValueError):
                profiles.parse(line)
        with self.assertRaises(ValueError):
            json.loads('{"x":1,"x":2}', object_pairs_hook=profiles.unique)

    def test_discover(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            relative = root / 'Profiles/test 100%'
            relative.mkdir(parents=True)
            other = root / 'Other'
            other.mkdir()
            ini = root / 'profiles.ini'
            ini.write_text('[Profile0]\nName=Demo\nIsRelative=1\nPath=Profiles/test 100%\n'
                           f'[Profile1]\nIsRelative=0\nPath={other}\n'
                           '[InstallABC]\nDefault=Other\n[Profile2]\nPath=missing\n', encoding='utf-8')
            self.assertEqual(list(profiles.discover(ini)), [('Demo', relative), ('Profile1', other)])
            ini.write_text('invalid', encoding='utf-8')
            with self.assertRaises(ValueError):
                list(profiles.discover(ini))


if __name__ == '__main__':
    unittest.main()
