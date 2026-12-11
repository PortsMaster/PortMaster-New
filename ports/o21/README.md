## Notes

Thanks to [Friedrich von Never and the O21 contributors](https://github.com/ForNeVeR/O21) for this free remake of U-95, the 1995 NIKITA arcade game that was one of the first hits of the Russian-speaking gaming community.

The original game files are not included. See `gamedata/PUT_U95_FILES_HERE.txt`:

- Copy the `U95` folder of your own copy of U-95 (NIKITA, 1995) to `ports/o21/gamedata/`, so that `ports/o21/gamedata/U95/U95.EXE` exists.

## Controls

| Button | Action |
|--|--|
| D-pad | Move the submarine (arrow keys) |
| A | Fire (Space) |
| Start | Pause (F3) |
| Y | Restart (F2) |
| Left stick | Mouse cursor for the menus and on-screen buttons |
| R1 | Left mouse click |
| X | Slow cursor (hold) |
| Start + Select | Quit |

## Compile

```bash
git clone https://github.com/ForNeVeR/O21.git
cd O21
git apply patches/o21-portmaster.patch   # also adds O21.Game/rd.xml
dotnet publish O21.Game/O21.Game.fsproj -c Release -r linux-arm64 --self-contained true -p:PublishAot=true -p:PublishReadyToRun=false -p:TieredCompilation=false -p:TreatWarningsAsErrors=false
```

`global.json` asks for .NET SDK 11.0.100, so use that SDK or lower the version in it.

### raylib 5.5

Raylib-CSharp 5.0.0 binds raylib 5.5 and ships no linux-arm64 library. Build it with SDL2 and native GLES2:

```bash
git clone --depth 1 --branch 5.5 https://github.com/raysan5/raylib.git
cd raylib
git apply patches/raylib-5.5-no-pulseaudio.patch
mkdir build && cd build
cmake .. -DPLATFORM=SDL -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON -DBUILD_EXAMPLES=OFF -DOPENGL_VERSION="ES 2.0"
make -j"$(nproc)"
cp raylib/libraylib.so.5.5.0 libs.aarch64/libraylib.so
```

The patch defines `MA_NO_PULSEAUDIO`, so miniaudio goes straight to ALSA.
