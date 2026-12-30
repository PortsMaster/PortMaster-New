## Notes

D-TRK is a free, open-source (GPL-3.0) 16-track standalone music tracker and 64-voice synthesizer.

Created by [deemonoise](https://github.com/deemonoise/D-TRK). Thanks to the PortMaster team and community testers for handheld compatibility testing, and to the SDL2, DejaVu fonts, and open-source DSP communities.

### Remapping buttons (`controls.cfg`)

If your handheld or clone has mismatched buttons:

1. Open **FILE → SYSTEM → Buttons… → Map buttons…** to bind all 14 controls interactively (supports raw SDL2 buttons, D-pad hats, and analog axes/triggers).
2. If navigation buttons do not work out of the box, create `dtrk/userdata/settings/controls.cfg` with a single line `log = 1`, launch D-TRK, press each button in order, and copy the logged `Input raw:` codes from `dtrk/log.txt` into `controls.cfg`.
3. Choose **Buttons… → Reset to defaults** (or delete `controls.cfg`) to restore the default mapping.

### Project data

Projects, samples, presets, renders, and settings are stored in `dtrk/userdata/` so they are preserved across port updates. Put MIDI files for import in `userdata/midi/` and WAV files in `userdata/samples/`.

## Controls

| Button | Action |
| --- | --- |
| D-pad | Move cursor / select row or track |
| A | Confirm / enter note on empty GRID step |
| A + D-pad | Edit note/drum (Left/Right scale or lane, Up/Down octave or toggle) or value (Left/Right ±1, Up/Down ±10) |
| B | Back / close dialog |
| X | Context menu (in INST: preview) |
| Y | Encoder click (toggles edit mode where available) |
| L1 / R1 | Previous / next screen (from GRID, L1 opens FILE) |
| L2 / R2 | Previous / next tab or GRID view (in MIX TRACKS: select track) |
| Select | Shift (Select + L2/R2 changes track, Select + A clears, Select + B undoes) |
| Start | Start / stop playback (L2 + Start triggers Fill) |

To exit cleanly back to your frontend, open **FILE → Quit tracker**.

## Compile

```sh
git clone https://github.com/deemonoise/D-TRK.git
cd D-TRK
make -C ports/common -j"$(nproc)" BUILD=../../target/ports/aarch64 all
strip target/ports/aarch64/d-trk
```

For cross-compilation targeting older GLIBC (`<= 2.27`), build with an `aarch64-linux-gnu-g++` toolchain using `-static-libgcc -static-libstdc++ -Wl,--allow-shlib-undefined` against `libSDL2-2.0.so.0`.
