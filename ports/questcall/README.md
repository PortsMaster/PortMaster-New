## Notes

QuestCall is a kid-friendly, encrypted push-to-talk voice walkie-talkie and RetroArch Netplay relay built in pure Go for Linux gaming handhelds. It uses Yggdrasil mesh networking (with optional Telegram bridge fallback), ALSA (`arecord` / `aplay`) voice messaging with oldest-unread playback and arrival chimes, D-pad voice clip browsing, an on-device QR Admin Setup portal (`Select`), and a `--daemon` background mode (`Start`) that keeps mesh peering and Netplay alive (`127.0.0.1:55435`) while playing games.

QuestCall reads handheld gamepad events directly through Linux `evdev` and renders natively via Wayland or `fbdev`, so `gptokeyb2` is intentionally omitted to avoid duplicate push-to-talk events. Optionally set `ALSA_CAPTURE_DEVICE` if your handheld needs a specific ALSA capture PCM device (auto-detection probes `arecord -l`).

Thanks to [Is0cre](https://github.com/Is0cre/questcall) ([questcall.online](https://questcall.online)) for QuestCall, the [yggdrasil-go](https://github.com/yggdrasil-network/yggdrasil-go) maintainers for embedded mesh networking, and Is0cre for packaging it for PortMaster.

## Controls

| Button | Action |
|--|--|
| D-Pad Left / Right | Switch contact or `GROUP` channel |
| D-Pad Up / Down | Browse cached voice clips in clip menu |
| Hold A | Record and send encrypted voice message |
| B | Play oldest unread clip (or selected clip) / stop playback |
| Y | Toggle RetroArch Netplay tunnel (`127.0.0.1:55435`) |
| Select | Open or close on-device QR Admin Setup portal |
| LB / RB | Step previous / next clip |
| Start | Hide UI and hand off to background daemon (`--daemon`) |
| Select + Start | Quit QuestCall completely |

## Compile

```shell
git clone https://github.com/Is0cre/questcall.git
cd questcall
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o questcall.aarch64 ./cmd/questcall
```
