#!/usr/bin/env python3
"""
Adds the "<port>/port.json:v2" entries build_release.py needs to releases/manifest.json, once, before the first
build with them (see the note in build_release.py): "<build hash>:<raw hash>" for each port whose port.json is
still the one its last build used. A port.json changed since then is left out, so the next build sees it as
changed and rebuilds the port if it needs to.

    python3 tools/update_manifest.py   (from the repo root, with releases/manifest.json from the latest release)
"""

import json
import sys

from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'libs'))

from util import hash_file, port_build_hash, port_info_load


MANIFEST_FILE = Path("releases/manifest.json")
PORTS_DIR = Path("ports")


def main():
    if not MANIFEST_FILE.is_file():
        print(f"Error: {MANIFEST_FILE} not found!")
        return 1

    with MANIFEST_FILE.open('r') as fh:
        manifest = json.load(fh)

    if "0000.version" in manifest:
        print(f"{MANIFEST_FILE} already has its :v2 entries (0000.version {manifest['0000.version']}).")
        return 0

    added = []
    changed = []

    for port_dir in sorted(PORTS_DIR.iterdir()):
        port_json_file = port_dir / "port.json"
        rel_path = f"{port_dir.name}/port.json"

        if not port_json_file.is_file() or rel_path not in manifest:
            continue

        ## Only the port.json the port was last built with: its build hash goes with that raw hash.
        if hash_file(port_json_file) != manifest[rel_path]:
            changed.append(port_dir.name)
            continue

        port_info = port_info_load(port_json_file, port_dir.name)
        if port_info is None:
            continue

        manifest[f"{rel_path}:v2"] = f"{port_build_hash(port_info)}:{manifest[rel_path]}"
        added.append(port_dir.name)

    manifest["0000.version"] = "2"

    with MANIFEST_FILE.open('w') as fh:
        json.dump(manifest, fh, sort_keys=True, indent=2)

    print(f"Added :v2 entries for {len(added)} ports.")
    if changed:
        print(f"Left out {len(changed)} with a port.json changed since the last build (the next build checks them): {', '.join(changed)}")

    return 0


if __name__ == '__main__':
    sys.exit(main())
