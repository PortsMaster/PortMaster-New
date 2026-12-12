# Bundled component licenses and corresponding source

This is not a blanket license for the package. The notices below apply to their respective components. No original commercial soundtrack or third-party D-Mod is redistributed in this package.

## Engine

GNU FreeDink 109.6: Seth A. Robinson, Sylvain Beucler, Dan Walma, Shawn Betts and the contributors listed in `AUTHORS-freedink.txt`.

Most engine files are GPL-3.0-or-later. Several compiled graphics and other source files explicitly specify AGPL-3.0-or-later. The combined executable is conveyed under AGPL-3.0-or-later, using GPLv3 section 13 for the GPL components. See `GPL-3.0.txt`, `AGPL-3.0.txt` and the original per-file notices in the complete source archive.

The PortMaster changes, dated 2026-10-22 and 2026-12-09, select native GLES2, correct indexed palette sampling without changing asset or font RGB values, prefer the local installed resource directory, guard a removed Android hint, initialize dynamic Ogg decoding before codec enumeration, and fix sound-effect chunk ownership on SDL2_mixer 2.6. The build force-includes the generated gnulib configuration. These changes were generated with AI assistance and retain the affected files' existing licenses. The complete upstream engine source, exact patch and build script are in the separate matching `freedink-source.tar.gz` download, not in the installed port.

The embedded Wine VGA font is LGPL-2.1-or-later, copyright 2004 Huw D M Davies and Dmitry Timoshkov. See `LGPL-2.1.txt`; its array and preferred font source are in the engine source archive in the separate source download. Gnulib's per-file notices are retained there. GLM headers contribute inline code under their MIT/Expat license; see `LICENSE-GLM.txt`.

## Base adventure and replacement media

GNU freedink-data 1.08.20190120 is not uniformly GPL-licensed.

* The original game data is copyright 1997, 1998, 1999, 2002, 2003 Seth A. Robinson, under the zlib-style permission notice reproduced verbatim in `LICENSE-original-data.txt`.
* Replacement sounds, music and translations have individual licenses and credits. These include GPLv3+, CC-BY 3.0, CC-BY-SA 3.0, Free Art, EFF Open Audio License 1.0.1, public domain and WTFPL material. `README-REPLACEMENTS.txt` is the authoritative per-asset attribution map; the complete upstream license directory is included here as `data-licenses/`.
* No original audio is restored from another game installation. Effects absent from GNU's release remain absent.

The installed `dink/` tree retains the released assets and editable scripts. The separate `freedink-source.tar.gz` download contains the complete, unmodified upstream data source release, including the preferred editable media sources, notices, documentation and Makefile. Extract its `freedink-data-1.08.20190120.tar.gz` to obtain that complete release. The data itself is not modified by this port.

## Fonts and MIDI instruments

`share/freedink/LiberationSans-Regular.ttf`: Liberation Sans 1.04.93, copyright Red Hat, under GPLv2 with the font and installation exceptions. See `LICENSE-Liberation.txt` and `GPL-2.0.txt`. The corresponding upstream font source archive is in the separate source download.

`TimGM6mb.sf2`: Tim Brechbill's General MIDI soundfont, GPL-2.0. See `LICENSE-TimGM6mb.txt` and `GPL-2.0.txt`. The editable soundfont itself is provided, unmodified; it is used by the firmware's SDL2_mixer/FluidSynth MIDI decoder.

## Port files

The original PortMaster FreeDink port is credited to Cebion. This package adapts its existing metadata, credits and D-Mod setup guidance from `PortsMaster/PortMaster-New/ports/freedink`; the updated launcher and engine patches retain the AI-assistance disclosure below.

MiniFE is built from Cebion/minife commit `09f25e2d79f9092f1f0e61f706080297a25ea66c`. Its compiled `src/main.cpp` specifies GPL-3.0-or-later; the source archive retains both upstream root license files. See `LICENSE-MiniFE.txt` and `AUTHORS-MiniFE.txt`. The port adapts adventure filtering, a 640x480 fullscreen layout, safe selection handoff, and BMP loading. These AI-assisted changes are dated 2026-10-22 and keep the source license.

MiniFE's bitmap font has its original three-clause BSD notice; its background is GPL-3.0-or-later. See `LICENSE-MiniFE-assets.txt`. BMP conversion preserves image RGB values. Guichan 0.8.2 is statically linked under its three-clause BSD terms; see `LICENSE-Guichan.txt`. The bundled stock sdl12-compat release-1.2.76 shim is zlib-licensed, with the additional upstream dr_mp3 notice retained in `LICENSE-sdl12-compat.txt`. The matching MiniFE, Guichan and shim sources, patch and build helper are in the separate corresponding-source archive.

The launcher, control configuration and build/packaging helpers were generated with AI assistance for this port. They are distributed under GPL-3.0-or-later. System SDL2, SDL2_image/mixer/ttf/gfx, FluidSynth, fontconfig, the GPU driver and PortMaster's tools are used from the firmware, not bundled. The SDL 1.2 shim is not a copy of core SDL2.

## Distribution

When offering `freedink.zip` for download, provide the matching `freedink-source.tar.gz` alongside it with equivalent access and clearly identify the source download. The runtime ZIP alone does not contain complete corresponding source. Retain the supplied notices, licenses and credits in redistributed packages.
