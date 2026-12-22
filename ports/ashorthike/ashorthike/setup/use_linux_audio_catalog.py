import hashlib
import pathlib
import sys

source, destination = map(pathlib.Path, sys.argv[1:])
data = bytearray(source.read_bytes())
digests = {
    '800d5e6f4a91366810ee6b6b3c8a29245140824daaba953f4236a4408aa8128e',  # Steam depot 1055543
    'def85e31263ba3b31ebd966e8d88a76fd54d3faee03e0a4f9d0a77f1a3f79c31',  # GOG 1.10.1 (85630)
}
actual = hashlib.sha256(data).hexdigest()
if actual not in digests:
    raise SystemExit(
        f'Unexpected Unity.Addressables.dll build (size={len(data)}, sha256={actual}, expected one of {sorted(digests)})'
    )

# The player reports Android, while the Linux game's Addressables catalog
# and audio bundles are packed under assets/aa/Linux. Keep that folder name.
method = 12054  # PlatformMappingService.GetPlatform, MethodDef 0x06000108.
if data[method:method + 12] != bytes.fromhex('2e280001000a28070100062a'):
    raise SystemExit('Unexpected platform lookup IL')
data[method + 1:method + 12] = bytes((0,) * 9 + (0x19, 0x2a))  # Linux enum value 3.
destination.write_bytes(data)
