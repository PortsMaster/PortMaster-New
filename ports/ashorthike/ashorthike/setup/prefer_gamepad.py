import hashlib
import pathlib
import re
import struct
import sys

source, destination = map(pathlib.Path, sys.argv[1:3])
assembly = bytearray(source.read_bytes())
# Both stores ship the same code, compiled separately: only positions and
# metadata tokens differ. Tokens are written in file (little-endian) order.
builds = {
    # Steam Linux depot 1055543, manifest 149383706910377774
    '51fc7c2e8e3f700c2a1e5ecf8234dcc5b3c3590e78d067f37facf91431e8ab97': dict(
        touch_rva=147279,
        awake='320273af000006286501000a2a00',
        get_game_object='c000000a', set_active='d600000a',
        button_name=273304,
        button_name_sha='ac3267ef8be030d118993a09f58c4530c1f3023b1f3439cf17fb31f47930a501',
        get_bindings='6006000a', get_count='6a09000a', get_item='6b09000a',
        button1=0x04000d74, label_a=0x70002378, question_mark='01560070',
        method_row=492936, method_rva=280984,
        culling=140509, culling_il='284208000616fe01'),
    # GOG Linux installer 1.10.1 (85630)
    'ac010a25238df1f01865b9ee46d8c8909d45954bc7a2a0c4fbb80049a2d29b87': dict(
        touch_rva=146411,
        awake='320273af000006286301000a2a00',
        get_game_object='be00000a', set_active='d400000a',
        button_name=272436,
        button_name_sha='142f76dfe464406fe272685018f3df4fd2031a660698e2e5e1dd64ec0aef7ea7',
        get_bindings='4706000a', get_count='5109000a', get_item='5209000a',
        button1=0x04000d6c, label_a=0x70001f0a, question_mark='c24f0070',
        method_row=491298, method_rva=280116,
        culling=139641, culling_il='283308000616fe01'),
}
actual_digest = hashlib.sha256(assembly).hexdigest()
build = builds.get(actual_digest)
if build is None:
    raise SystemExit(
        f'Unsupported Assembly-CSharp.dll build (size={len(assembly)}, sha256={actual_digest}, expected one of {sorted(builds)})'
    )

pe_header = struct.unpack_from('<I', assembly, 0x3c)[0]
sections = struct.unpack_from('<H', assembly, pe_header + 6)[0]
optional_size = struct.unpack_from('<H', assembly, pe_header + 20)[0]
section_table = pe_header + 24 + optional_size
method_rva = build['touch_rva']  # GameSettings.get_isTouchScreen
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
original_awake = bytes.fromhex(build['awake'])
if assembly[awake:awake + len(original_awake)] != original_awake:
    raise SystemExit('Unexpected IL or padding in TouchScreenControls.Awake')
hide_touch_controls = bytes.fromhex(
    f"360228{build['get_game_object']}166f{build['set_active']}2a")
assembly[awake:awake + len(hide_touch_controls)] = hide_touch_controls

# ExtendedQualitySettings.LoadSettingsPrefs reads the saved shadows, effects and
# base level only when Unity starts at quality level 5 (custom). This player
# starts at 4, so the game replaced them with that level's values on every
# launch. Always read them: skip the level check and the branch that resets them.
level_check = list(re.finditer(
    rb'\x28..\x00\x0a\x1b\x2e\x06'  # if (QualitySettings.GetQualityLevel() != 5) {
    rb'\x28..\x00\x06\x2a'          #     SynchronizeSettingsWithQualityLevel(); return; }
    rb'\x72..\x00\x70\x15\x28',     # PlayerPrefsAdapter.GetInt("base_level", -1)
    assembly, re.DOTALL))
if len(level_check) == 1:
    start = level_check[0].start()
    assembly[start:start + 8] = bytes(6) + b'\x2b\x06'  # nop x6, br.s
else:
    print('  Graphics settings check not found; the game will reset them at launch.')

# I18n.FindLanguages skips external CSV files on mobile. The host starts in
# player/, so use "." in place of the desktop Application.dataPath directory.
language_scan = list(re.finditer(
    rb'\x28..\x00\x06\x3a\xc8\0\0\0'  # console check
    rb'\x28..\x00\x0a\x3a\xbe\0\0\0'  # mobile check
    rb'\x28..\x00\x0a\x2d\x11.{32}'   # editor and desktop paths
    rb'(?=\x0d\x02\x09\x28..\x00\x0a)',  # store path, Directory.GetFiles
    assembly, re.DOTALL))

# Resolve the existing "." string in the build's CLI user-string heap.
metadata = assembly.index(b'BSJB')
strings_header = assembly.index(b'#US\0', metadata) - 8
strings_offset, strings_size = struct.unpack_from('<II', assembly, strings_header)
strings_start = metadata + strings_offset
dot = assembly.find(b'\x03.\0\0', strings_start, strings_start + strings_size)
if len(language_scan) == 1 and dot >= 0:
    start, end = language_scan[0].span()
    load_dot = b'\x72' + struct.pack('<I', 0x70000000 + dot - strings_start)
    # Preserve the iterator's branch targets and exception table.
    assembly[start:end] = load_dot.ljust(end - start, b'\0')
    print('  Custom languages enabled: player/LANG_Name.yarn_lines.csv')
else:
    print('  Custom language scan unavailable for this build.')

# GetButtonName may run before bindings are available. Supply the standard
# Xbox face labels for those four actions and keep all real binding names.
method = build['button_name']  # Fat header.
button_name = method + 12
original_code = bytes(assembly[button_name:button_name + 174])
if hashlib.sha256(original_code).hexdigest() != build['button_name_sha']:
    raise SystemExit('Unexpected IL in GameActionSet.GetButtonName')
lookup_or_fallback = bytes.fromhex(
    '07 2d21'             # 97: if (binding != null), use its original label at 133.
    f"03 6f{build['get_bindings']}"  # 100: action.Bindings
    f"25 6f{build['get_count']}"  # 106: keep the list on the stack and read Count.
    '2d07'               # 112: if there is an entry, fetch it at 121.
    '26'                 # 114: discard the empty list.
    '3836000000 00'      # 115: branch to the fallback at 174.
    f"16 6f{build['get_item']} 0b"  # 121: binding = list[0]
    '07 2cf0 0000'       # 128: if entry is null, use the fallback.
)
assert len(lookup_or_fallback) == 36
new_code = bytearray(original_code)
new_code[97:133] = lookup_or_fallback
for index in range(4):
    field = build['button1'] + index  # GameActionSet.button1 to button4.
    label = build['label_a'] + index * 4  # The game's existing A, B, X, Y strings.
    new_code.extend(b'\x03\x02\x7b' + struct.pack('<I', field))
    new_code.extend(b'\x33\x06')  # If this is another action, skip this return.
    new_code.extend(b'\x72' + struct.pack('<I', label) + b'\x2a')
new_code.extend(bytes.fromhex(f"72{build['question_mark']} 2a"))  # Other unbound actions use '?'.

# Relocate this method to unused .text padding while keeping its existing
# locals and finally handler. No other method body or metadata row moves.
header = bytearray(assembly[method:button_name])
struct.pack_into('<I', header, 4, len(new_code))
eh = bytes(assembly[button_name + 176:button_name + 192])
if eh[:2] != b'\x01\x10':
    raise SystemExit('Unexpected exception section in GameActionSet.GetButtonName')
new_method = header + new_code + b'\0' * (-len(new_code) % 4) + eh
if assembly[section_table:section_table + 8] != b'.text\0\0\0':
    raise SystemExit('Unexpected PE section order')
virtual_size, text_rva, raw_size, raw_start = struct.unpack_from('<IIII', assembly, section_table + 8)
new_offset = (raw_start + virtual_size + 3) & ~3
new_end = new_offset + len(new_method)
if new_end > raw_start + raw_size:
    # The GOG build has too little padding. Append one file block to .text; the
    # sections after it move in the file, but keep their addresses in memory.
    text_end = raw_start + raw_size
    grow = 512  # FileAlignment
    if struct.unpack_from('<I', assembly, pe_header + 24 + 36)[0] != grow:
        raise SystemExit('Unexpected PE file alignment')
    next_rva = struct.unpack_from('<I', assembly, section_table + 40 + 12)[0]
    if new_end > text_end + grow or text_rva + raw_size + grow > next_rva:
        raise SystemExit('Not enough unused space to relocate GetButtonName')
    assembly[text_end:text_end] = bytes(grow)
    raw_size += grow
    struct.pack_into('<I', assembly, section_table + 16, raw_size)
    code_size = struct.unpack_from('<I', assembly, pe_header + 24 + 4)[0]
    struct.pack_into('<I', assembly, pe_header + 24 + 4, code_size + grow)
    for index in range(1, sections):
        pointer = section_table + 40 * index + 20
        struct.pack_into('<I', assembly, pointer, struct.unpack_from('<I', assembly, pointer)[0] + grow)
if any(assembly[new_offset:new_end]):
    raise SystemExit('The space for GetButtonName is not empty')
method_row = build['method_row']
if struct.unpack_from('<I', assembly, method_row)[0] != build['method_rva']:
    raise SystemExit('Unexpected GetButtonName MethodDef row')
struct.pack_into('<I', assembly, method_row, text_rva + new_offset - raw_start)
struct.pack_into('<I', assembly, section_table + 8, new_end - raw_start)
assembly[new_offset:new_end] = new_method

if sys.argv[3:] == ['--culling']:
    # GameSettings normally turns its culling groups off on mobile.
    setter = build['culling'] + 1  # Tiny header.
    if assembly[setter:setter + 8] != bytes.fromhex(build['culling_il']):
        raise SystemExit('Unexpected culling initializer IL')
    assembly[setter + 5] = 0x17  # Enable the existing groups on this mobile player.

destination.write_bytes(assembly)
