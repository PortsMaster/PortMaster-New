## Notes

Thanks to House House for creating Untitled Goose Game, where the best puzzles are solved by being as annoying as possible.

This port does not include the game: it needs the **macOS version** of Untitled Goose Game. With Steam on Windows or Linux, open the Steam console (`steam://open/console` in a browser) and enter
`download_depot 837470 837472 2292512959993247102`; Steam saves it in `steamapps/content/app_837470/depot_837472`. Copy `Untitled Goose Game.app` from there into
`ports/untitledgoose/gamedata/`, then start Untitled Goose Game from the Ports menu. The first launch builds the
game on the handheld from your copy (5 to 10 minutes, once). Unity's Android player comes with the port (`donor/`: small games built with Unity for it, whose APKs carry the player); nothing is downloaded, no Wi-Fi. It needs a 64-bit (aarch64) handheld.

The game runs on Unity's own Android player, through
[portmaster-unity](https://github.com/wild1walker/portmaster-unity)'s `ua_host` (its mono-arm64
route). The game starts without Steam. `ua_host` stands in for Steam's library (`libsteam_api`) with a stub that answers as a PC without Steam does: starting Steam fails, and the game goes on without achievements
([source](https://github.com/wild1walker/portmaster-unity/blob/main/runtime/host/steamstub.c)).

Saves and settings are in `ports/untitledgoose/data/`; the game's options are in
`ports/untitledgoose/port.env`.

## Controls

| Button | Action |
|--|--|
| Left stick | Move |
| B (hold) | Run (the game shows A) |
| A | Grab (the game shows B) |
| Y | Honk (the game shows X) |
| L2 (hold) | Crouch |
| R2 | Flap |
| L1 (hold) | Zoom in |
| R1 (hold) | Zoom out |
| Select | To-do list |
| Start | Pause |
| Select + Start | Quit |

## Compile

The port folder is made by portmaster-unity's `pmunity port new` from the port's settings,
`port.toml`. On Linux or macOS with git, Docker and Python 3.11 or newer:

```sh
git clone --recurse-submodules https://github.com/wild1walker/portmaster-unity.git
cd portmaster-unity
ARCH=arm64 runtime/build.sh                                 # ua_host, the 64-bit runtime (Docker)
runtime/mono64/build.sh; tools/mono64/build-mono.sh <line> tools/mono64/work  # the Mono bridge and Unity's Mono, aarch64 (Docker)
setup-rs/tools/build_pmu.sh tools/port/out/pmu               # the setup's tools, pmu, aarch64 (Docker)
tools/asmpatch/build.sh                                     # asmpatch (.NET 8 SDK)
python3 -m pip install -r convert/requirements.txt
cd convert
python3 -m pmunity port new untitledgoose --out <port folder>   # reads <port folder>/port.toml
DONORS=<donor folder> python3 -m pmunity port package <port folder>   # -> <port folder>/out/untitledgoose.zip
```

The port's own small programs are in `src/`:

```sh
# goosewarm.dll (Mono's mcs); <Managed>: Contents/Resources/Data/Managed of your copy
mcs -optimize+ -target:library -nostdlib -noconfig -out:goosewarm.dll -lib:"<Managed>" -r:mscorlib.dll -r:System.dll \
  -r:System.Core.dll -r:netstandard.dll -r:UnityEngine.dll -r:UnityEngine.CoreModule.dll -r:Assembly-CSharp.dll src/GooseWarm.cs
aarch64-linux-musl-gcc -static -O2 -o bytepatch src/bytepatch.c     # setup/files/bytepatch
aarch64-linux-musl-gcc -static -O2 -o meshslim src/meshslim.c       # setup/files/meshslim
```
