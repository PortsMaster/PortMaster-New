## Notes

Thanks to Dennaton Games (Jonatan Söderström and Dennis Wedin) and [Devolver Digital](https://devolverdigital.com/) for Hotline Miami, where one hit kills you or anyone else, so every floor is a split-second puzzle you restart in an instant.

- **GOG or Steam, Linux version.** The game goes into `ports/hotlinemiami/gamedata/`.
  - **GOG:** put the Linux installer (`gog_hotline_miami_*.sh`) into `ports/hotlinemiami/gamedata/` as it is. The first launch takes the game files out of it and deletes it; that needs about 550 MB more free space while it runs.
  - **Steam (or an installed Linux copy):** copy `Hotline`, `HotlineMiami_GL.wad` and the `.ogg` music. On Linux (or Steam Deck) they are in the game's install folder. On Windows or Mac, Steam installs a different version; get the Linux files by opening `steam://open/console` in a browser and entering `download_depot 219150 219155`, then copy them from the folder Steam names when the download finishes.
  - The Windows version does not work: it is a different game program.
- The first launch compiles the game's own Linux program for your device (about 10 to 20 minutes, once), with a progress screen. It needs about 300 MB of free space while it runs; afterwards only the finished game (about 25 MB) stays next to the game files. If it stops, launch again and it continues where it left off; the reason is in `ports/hotlinemiami/setup_log.txt`.
- When the build is done, pick the game's language (English, French, Brazilian Portuguese, Spanish, Russian, German, Polish, Japanese or Korean) with the d-pad and A. To change it later, set `language=` in `ports/hotlinemiami/conf/HotlineMiami/hotline.cfg`: 0 English, 1 French, 2 Brazilian Portuguese, 3 Spanish, 4 Russian, 5 German, 6 Polish, 7 Japanese. Korean is `language=0` plus an empty file `ports/hotlinemiami/conf/korean` (delete that file to go back to English); its first launch takes about a minute longer while the Korean patch is applied.
- Saves and settings: `ports/hotlinemiami/conf/HotlineMiami/`. Log: `ports/hotlinemiami/log.txt`.

## Steam version

The Steam version closes itself unless Steam answers, so the port's runtime has a small stand-in for the Steam library. It tells the game that Steam is running and that its stats request was accepted; every other call returns nothing: no user, no achievements, no stats, no leaderboards. It is not a Steam emulator, and the game has no ownership check for it to answer. Source: [runtime/steam.c](https://github.com/Knifethrower/hotlinemiami-recomp/blob/main/runtime/steam.c). The GOG version is DRM-free and does not use it.

## Korean translation

Korean (한국어) uses the fonts and text of the Korean fan patch:

* 원래 제작 : 꼼수
* 번역 : 타마마중장, 나무위키

## Controls

| Button | Action |
|--|--|
| Left stick | Walk |
| Right stick | Aim |
| D-pad | Menus and walking |
| R1 / R2 | Punch, shoot, swing weapon |
| L1 / L2 | Pick up, throw weapon |
| A | Finish enemy, human shield, advance dialogue |
| Start | Pause menu |
| Select + Start | Quit |

Until you first use a right stick, you aim where you walk: the player turns to face the d-pad (or stick) direction, and a short d-pad tap turns on the spot. Hold L1 to keep your aim while walking. Once you push a right stick, aiming is normal twin-stick for the rest of the session.

## Compile

The port carries no game code: [Knifethrower/hotlinemiami-recomp](https://github.com/Knifethrower/hotlinemiami-recomp) has the lifter, the runtime, the progress screen and the scripts that build the kit (`hotlinemiami/hmkit.tar.xz`) and `tools/hmsplash`. On an x86-64 Ubuntu 24.04 host (WSL works):

### 1. Host packages, Rust and the Debian bullseye arm64 sysroot

```
sudo apt-get install clang lld llvm ninja-build cmake python3 curl patch xz-utils binutils-aarch64-linux-gnu debootstrap qemu-user-static
curl --proto '=https' -sSf https://sh.rustup.rs | sh -s -- -y
. ~/.cargo/env && rustup target add aarch64-unknown-linux-gnu
sudo debootstrap --arch=arm64 bullseye ~/chroot-bullseye http://deb.debian.org/debian
sudo chroot ~/chroot-bullseye apt-get install -y libsdl2-dev libgcc-10-dev
git clone https://github.com/Knifethrower/hotlinemiami-recomp.git && cd hotlinemiami-recomp
bash tools/fetch_third_party.sh
bash tools/build_lifter_a64.sh
```

### 2. Kit compiler (clang + lld 18.1.8, PGO-trained on the lifted game: needs the game's Linux `Hotline`)

```
mkdir -p ~/src && curl -fsSL https://github.com/llvm/llvm-project/releases/download/llvmorg-18.1.8/llvm-project-18.1.8.src.tar.xz | tar -xJ -C ~/src
mv ~/src/llvm-project-18.1.8.src ~/src/llvm-18.1.8
bash tools/clang_stage1.sh
~/hotline/target/release/hmlift gen /path/to/Hotline ~/hotline/train-gen
bash tools/clang_train.sh ~/hotline/train-gen
bash tools/clang_stage2_driver.sh pgo
```

### 3. Kit and progress screen

```
GAMEDIR=/path/to/game/folder bash tools/build_kit.sh
bash tools/build_splash.sh ~/hotline/hmsplash
```
