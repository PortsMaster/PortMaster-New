import hashlib
import pathlib
import struct
import sys

source, destination = map(pathlib.Path, sys.argv[1:3])
assembly = bytearray(source.read_bytes())
expected_digest = '51fc7c2e8e3f700c2a1e5ecf8234dcc5b3c3590e78d067f37facf91431e8ab97'
actual_digest = hashlib.sha256(assembly).hexdigest()
if actual_digest != expected_digest:
    raise SystemExit(
        f'Unsupported Assembly-CSharp.dll build (size={len(assembly)}, sha256={actual_digest}, expected={expected_digest})'
    )

pe_header = struct.unpack_from('<I', assembly, 0x3c)[0]
sections = struct.unpack_from('<H', assembly, pe_header + 6)[0]
optional_size = struct.unpack_from('<H', assembly, pe_header + 20)[0]
section_table = pe_header + 24 + optional_size
method_rva = 147279  # GameSettings.get_isTouchScreen (MethodDef 0x06000841)
for index in range(sections):
    _, address, raw_size, raw_offset = struct.unpack_from(
        '<IIII', assembly, section_table + 40 * index + 8)
    if address <= method_rva < address + raw_size:
        offset = raw_offset + method_rva - address
        break
else:
    raise SystemExit('The gamepad preference method is outside the file')

if assembly[offset] != 0x1a or assembly[offset + 1] != 0x28 or assembly[offset + 6] != 0x2a:
    raise SystemExit('Unexpected IL in GameSettings.get_isTouchScreen')

# Keep low-quality mobile optimizations while using the game's gamepad UI.
# Same-size tiny method body: nop x4, ldc.i4.0, ret.
assembly[offset + 1:offset + 7] = bytes((0, 0, 0, 0, 0x16, 0x2a))

# TouchScreenControls.Awake also creates a virtual controller directly.
# Disable its GameObject before registering that controller.
awake = 9721
original_awake = bytes.fromhex('320273af000006286501000a2a00')
if assembly[awake:awake + len(original_awake)] != original_awake:
    raise SystemExit('Unexpected IL or padding in TouchScreenControls.Awake')
hide_touch_controls = bytes.fromhex('360228c000000a166fd600000a2a')
assembly[awake:awake + len(hide_touch_controls)] = hide_touch_controls

# GetButtonName may run before bindings are available. Supply the standard
# Xbox face labels for those four actions and keep all real binding names.
method = 273304  # Fat header, MethodDef 0x06000e81.
button_name = method + 12
original_code = bytes(assembly[button_name:button_name + 174])
if hashlib.sha256(original_code).hexdigest() != 'ac3267ef8be030d118993a09f58c4530c1f3023b1f3439cf17fb31f47930a501':
    raise SystemExit('Unexpected IL in GameActionSet.GetButtonName')
lookup_or_fallback = bytes.fromhex(
    '07 2d21'             # 97: if (binding != null), use its original label at 133.
    '03 6f6006000a'      # 100: action.Bindings
    '25 6f6a09000a'      # 106: keep the list on the stack and read Count.
    '2d07'               # 112: if there is an entry, fetch it at 121.
    '26'                 # 114: discard the empty list.
    '3836000000 00'      # 115: branch to the fallback at 174.
    '16 6f6b09000a 0b'   # 121: binding = list[0]
    '07 2cf0 0000'       # 128: if entry is null, use the fallback.
)
assert len(lookup_or_fallback) == 36
new_code = bytearray(original_code)
new_code[97:133] = lookup_or_fallback
for index in range(4):
    field = 0x04000d74 + index  # GameActionSet.button1 to button4.
    label = 0x70002378 + index * 4  # The game's existing A, B, X, Y strings.
    new_code.extend(b'\x03\x02\x7b' + struct.pack('<I', field))
    new_code.extend(b'\x33\x06')  # If this is another action, skip this return.
    new_code.extend(b'\x72' + struct.pack('<I', label) + b'\x2a')
new_code.extend(bytes.fromhex('7201560070 2a'))  # Other unbound actions use '?'.

# Relocate this method to unused .text padding while keeping its existing
# locals and finally handler. No other method body or metadata row moves.
header = bytearray(assembly[method:button_name])
struct.pack_into('<I', header, 4, len(new_code))
eh = bytes(assembly[273492:273508])
if eh[:2] != b'\x01\x10':
    raise SystemExit('Unexpected exception section in GameActionSet.GetButtonName')
new_method = header + new_code + b'\0' * (-len(new_code) % 4) + eh
if assembly[section_table:section_table + 8] != b'.text\0\0\0':
    raise SystemExit('Unexpected PE section order')
virtual_size, text_rva, raw_size, raw_start = struct.unpack_from('<IIII', assembly, section_table + 8)
new_offset = (raw_start + virtual_size + 3) & ~3
new_end = new_offset + len(new_method)
if new_end > raw_start + raw_size or any(assembly[new_offset:new_end]):
    raise SystemExit('Not enough unused space to relocate GetButtonName')
method_row = 492936
if struct.unpack_from('<I', assembly, method_row)[0] != 280984:
    raise SystemExit('Unexpected GetButtonName MethodDef row')
struct.pack_into('<I', assembly, method_row, text_rva + new_offset - raw_start)
struct.pack_into('<I', assembly, section_table + 8, new_end - raw_start)
assembly[new_offset:new_end] = new_method

if sys.argv[3:] == ['--culling']:
    # GameSettings normally turns its culling groups off on mobile.
    setter = 140509 + 1  # Tiny header, MethodDef 0x0600085f.
    if assembly[setter:setter + 8] != bytes.fromhex('284208000616fe01'):
        raise SystemExit('Unexpected culling initializer IL')
    assembly[setter + 5] = 0x17  # Enable the existing groups on this mobile player.

destination.write_bytes(assembly)
