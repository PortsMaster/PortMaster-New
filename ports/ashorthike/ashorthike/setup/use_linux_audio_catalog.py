import hashlib
import pathlib
import sys

source, destination = map(pathlib.Path, sys.argv[1:])
data = bytearray(source.read_bytes())
digest = '800d5e6f4a91366810ee6b6b3c8a29245140824daaba953f4236a4408aa8128e'
actual = hashlib.sha256(data).hexdigest()
if actual != digest:
    raise SystemExit(
        f'Unexpected Unity.Addressables.dll build (size={len(data)}, sha256={actual}, expected={digest})'
    )

# The player reports Android, while the Steam game's Addressables catalog
# and audio bundles are packed under assets/aa/Linux. Keep that folder name.
method = 12054  # PlatformMappingService.GetPlatform, MethodDef 0x06000108.
if data[method:method + 12] != bytes.fromhex('2e280001000a28070100062a'):
    raise SystemExit('Unexpected platform lookup IL')
data[method + 1:method + 12] = bytes((0,) * 9 + (0x19, 0x2a))  # Linux enum value 3.
destination.write_bytes(data)
