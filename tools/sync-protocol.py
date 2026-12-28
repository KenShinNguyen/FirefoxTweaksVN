"""Refresh the bundled handler from a reviewed mpv-config checkout."""
import argparse
import hashlib
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / 'mpv/scripts/protocol_hook.lua'
lock = root / '_tests/protocol_hook.sha256'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--from-repo', type=Path, help='mpv-config checkout to compare or import')
parser.add_argument('--update', action='store_true', help='replace the snapshot and checksum')
args = parser.parse_args()
if args.update and not args.from_repo:
    parser.error('--update requires --from-repo')

if args.from_repo:
    source = (args.from_repo / 'scripts/protocol_hook.lua').read_bytes().replace(b'\r\n', b'\n')
    if args.update:
        target.write_bytes(source)
        lock.write_text(hashlib.sha256(source).hexdigest() + '\n')
    elif source != target.read_bytes():
        raise SystemExit('protocol_hook.lua differs from mpv-config')
if hashlib.sha256(target.read_bytes()).hexdigest() != lock.read_text().strip():
    raise SystemExit('Unexpected protocol_hook.lua change. Update the source in mpv-config first.')
