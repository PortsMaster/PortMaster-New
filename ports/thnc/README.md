## Notes

Thanks to Drillmation Systems for developing all theses games and releasing it under CC-BY-NC that allows us to host them. Also thanks to Team Shanghai Alice/ZUN for creating the Touhou Project itself.

## Controls

Controls differ slightly per each game.

| Button | Action |
|--|--| 
|DPAD / Left Stick|Movement|
|A|Shoot|
|B|Slide (1) / Focus / Bomb (3)|
|X|Bomb (2,4,5)|
|Start|Pause|
|Select|Bomb (1)|


## Compile

```shell
## Compile

### 1. Toolchain

Ubuntu 20.04's cross compiler keeps the glibc requirement at 2.29. arm64 packages come from Ubuntu Ports, which has to be the same release (focal) as the host, or the arm64 libraries can't be installed next to the amd64 ones. The existing sources are limited to amd64 so apt doesn't look for arm64 packages on the main archive. The `aarch64-linux-gnu-pkg-config` link is pkg-config's own cross wrapper, which Ubuntu doesn't install by itself.

```bash
sudo dpkg --add-architecture arm64
sudo sed -i 's/^deb http/deb [arch=amd64] http/' /etc/apt/sources.list
printf 'deb [arch=arm64] http://ports.ubuntu.com/ubuntu-ports focal%s main restricted universe multiverse\n' "" -updates -security | sudo tee /etc/apt/sources.list.d/arm64-ports.list
sudo apt-get update
sudo apt-get install -y --no-install-recommends python3 python3-clang-10 libclang1-10 libclang-10-dev gcc-aarch64-linux-gnu g++-aarch64-linux-gnu make pkg-config git ca-certificates libsdl2-dev:arm64 zlib1g-dev:arm64 libzip-dev:arm64
sudo ln -sf /usr/share/pkg-config-crosswrapper /usr/bin/aarch64-linux-gnu-pkg-config
```

### 2. gmloader-next

The fork adds three things on top of upstream. `USE_GME=1` builds libgme 0.6.6 into the loader and replaces the GameMusicEmu extension that Touhou 4 and 5 use for their NSF soundtracks, with the same 44100 Hz output and 760-sample reads as the original wrapper. A hook works around a runner bug where a new `audio_create_play_queue` queue never gets an audio source, which crashed the first `audio_queue_sound`. And an OpenSL ES shim, with skipping of missing optional runner libraries (both from [JeodC/gmloader-next](https://github.com/JeodC/gmloader-next)), lets Touhou 1's newer, Oboe-based runner load and play audio.

```bash
git clone --recursive https://github.com/Ganimoth/gmloader-next.git
cd gmloader-next
make -f Makefile.gmloader ARCH=aarch64-linux-gnu USE_GME=1 LLVM_FILE=/usr/lib/llvm-10/lib/libclang-10.so LLVM_INC=/usr/aarch64-linux-gnu/include/c++/9/aarch64-linux-gnu -j$(nproc)
aarch64-linux-gnu-strip -o ../gmloadernext.aarch64 build/aarch64-linux-gnu/gmloader/gmloadernext.aarch64
cd ..
```

### 3. Configuration

The runner calls a game's own extension functions directly and ignores anything the loader registers under the same name, so the games that use GME only get the built-in version when their extension isn't loaded. Touhou 4 and 5's config files need `disable_extensions` set to `true`; the loader prints a warning at startup when it isn't. GameMusicEmu is Touhou 4's only extension, and Touhou 1 has none.

```json
"disable_extensions" : true
```
```
