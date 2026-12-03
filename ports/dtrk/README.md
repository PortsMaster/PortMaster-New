# D-TRK

D-TRK is a free, open-source (GPL-3.0) 16-track standalone music tracker and 64-voice synthesizer.

## Controls

| Buttons | Action |
| --- | --- |
| **D-pad** | Move cursor / select row or track |
| **A** | Confirm / enter note on empty GRID step |
| **A + D-pad** | Edit note pitch (↑/↓ scale, ←/→ octave) or parameter value (←/→ ±1, ↑/↓ ±10) |
| **B** | Back / close dialog |
| **X** | Context menu (in INST: preview) |
| **Y** | Encoder click (toggles edit mode where available) |
| **L1 / R1** | Previous / next screen (from GRID, L1 opens FILE) |
| **L2 / R2** | Previous / next tab or GRID view (in MIX TRACKS: select track) |
| **Select** | Shift (**Select + L2/R2** changes track, **Select + A** clears, **Select + B** undoes) |
| **Start** | Start / stop playback (**L2 + Start** triggers Fill) |

To exit cleanly back to your frontend, open **FILE → Quit tracker**.

## Remapping buttons (`controls.cfg`)

If your handheld or clone has mismatched buttons:

1. Open **FILE → SYSTEM → Buttons… → Map buttons…** to bind all 14 controls interactively (supports raw SDL2 buttons, D-pad hats, and analog axes/triggers).
2. If navigation buttons do not work out of the box, create `dtrk/userdata/settings/controls.cfg` with a single line `log = 1`, launch D-TRK, press each button in order, and copy the logged `Input raw:` codes from `dtrk/log.txt` into `controls.cfg`.
3. Choose **Buttons… → Reset to defaults** (or delete `controls.cfg`) to restore the default mapping.

## Project data

Projects, samples, presets, renders, and settings are stored in `dtrk/userdata/` so they are preserved across port updates. Put MIDI files for import in `userdata/midi/` and WAV files in `userdata/samples/`.

## Source & License

- Repository: https://github.com/deemonoise/D-TRK
- License: GPL-3.0-only (see `dtrk/licenses/`)
