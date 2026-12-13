#!/usr/bin/env python3
"""Replaces entries of a port's data APK (pmunity's packing: stored, every file's data 4-byte aligned through a 0xD935
extra field) with a file, keeping every other entry's bytes and the packing. For trying a patched assembly on a handheld
without running the setup again. Python 3 standard library only (runs on the handheld).
    apk_replace.py <apk> <name in the apk> <new file> [<name> <new file> ...]
    (one pass: writes <apk>.tmp, checks it, renames it over <apk>)
The check: the same names in the same order, every entry's data aligned, the new entry's bytes (reading the old entries
to copy them already checks their CRCs); APK_REPLACE_CHECK=all also reads every other entry of the new file back."""
import os
import shutil
import struct
import sys
import zipfile
import zlib


def main(apk, *pairs):
    new_of = dict(zip(pairs[0::2], pairs[1::2]))
    tmp = apk + '.tmp'
    with zipfile.ZipFile(apk) as src:
        infos = src.infolist()
        for arc in new_of:
            if arc not in {i.filename for i in infos}:
                sys.exit(f'{arc}: not in {apk}')
        if any(i.compress_type != zipfile.ZIP_STORED for i in infos):
            sys.exit(f'{apk}: not a stored zip')
        with zipfile.ZipFile(tmp, 'w', compression=zipfile.ZIP_STORED, allowZip64=False) as z:
            for i in infos:
                zi = zipfile.ZipInfo(i.filename, date_time=i.date_time)
                zi.compress_type = zipfile.ZIP_STORED
                zi.external_attr = i.external_attr
                off = z.fp.tell() + 30 + len(i.filename.encode())
                pad = (-(off + 4)) % 4
                zi.extra = struct.pack('<HH', 0xD935, pad) + b'\0' * pad
                new = new_of.get(i.filename)
                zi.file_size = os.path.getsize(new) if new else i.file_size
                with (open(new, 'rb') if new else src.open(i)) as fi, z.open(zi, 'w') as fo:
                    shutil.copyfileobj(fi, fo, 1 << 20)
    # check (see above)
    with zipfile.ZipFile(apk) as a, zipfile.ZipFile(tmp) as b, open(tmp, 'rb') as f:
        ia, ib = a.infolist(), b.infolist()
        assert [x.filename for x in ia] == [x.filename for x in ib]
        for x in ib:
            f.seek(x.header_offset)
            h = f.read(30)
            n, e = struct.unpack_from('<HH', h, 26)
            assert (x.header_offset + 30 + n + e) % 4 == 0, x.filename
        for arc, new in new_of.items():
            assert b.read(arc) == open(new, 'rb').read(), arc
        if os.environ.get('APK_REPLACE_CHECK') == 'all':
            for x, y in zip(ia, ib):
                if x.filename not in new_of:
                    c = 0
                    with b.open(y) as fy:
                        for chunk in iter(lambda: fy.read(1 << 20), b''):
                            c = zlib.crc32(chunk, c)
                    assert c == x.CRC, x.filename
    os.replace(tmp, apk)
    print(f'{apk}: {", ".join(os.path.basename(a) for a in new_of)} replaced, {len(ib)} entries, aligned, checked')


if __name__ == '__main__':
    if len(sys.argv) < 4 or len(sys.argv) % 2:
        sys.exit(__doc__)
    main(*sys.argv[1:])
