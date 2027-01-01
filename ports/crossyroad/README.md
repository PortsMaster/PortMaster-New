## Notes

Thanks to [Hipster Whale](https://www.hipsterwhale.com/) for Crossy Road, an endless arcade hopper where every hop across a road, river or train track is a gamble that one wrong step ends.

** This port uses the free Android version from Google Play.** Install [Crossy Road](https://play.google.com/store/apps/details?id=com.yodo1.crossyroad) from Google Play on your Android phone, then get its APK one of two ways:

- **On the phone:** install [AntiSplit M](https://github.com/AbdurazaaqMohammed/AntiSplit-M) from its GitHub, open it, tap "Select from installed apps", choose Crossy Road and pick an output folder for the new APK.
- **On a PC:** `adb shell pm path com.yodo1.crossyroad` lists the APK files and `adb pull <path>` copies each one.

Copy the APK (or `base.apk` and the `split_config.*.apk` files) to `ports/crossyroad/gamedata/`.
The first launch installs the game from your copy (a few minutes, once) and then deletes the files you put in `gamedata/` (`keep_installers=1` in `ports/crossyroad/setup.txt` keeps them).
The game picks its own quality settings when it starts: it checks whether the device is a weak one and applies its performance rules, so on low-end handhelds it may lower its quality by itself to keep the frame rate up.

## Controls

| Key | Action |
|--|--|
| D-pad / Left stick | Rotate / menus |
| A | Confirm / Jump |
| Select + Start | Quit |

## Compile

`ua_host64` comes from portmaster-unity's runtime (loader for Unity's Android player, Android shims, JNI and media layers), built in Docker for aarch64 (an Ubuntu 20.04 image, glibc 2.30 at most):

```bash
git clone --recurse-submodules https://github.com/wild1walker/portmaster-unity.git portmaster-unity
cd portmaster-unity
ARCH=arm64 runtime/build.sh
```

The Crashlytics patch tool (`il2cpp_stub`) is one static aarch64 program built from `patches/tools/il2cpp_stub/`. It needs an aarch64 cross compiler:

```bash
sudo apt install gcc-aarch64-linux-gnu
cd patches
sh tools/il2cpp_stub/build.sh out
```

The setup's hooks and settings are in `patches/hooks/` and `patches/port.toml`; `patches/README.md` explains how the patch finds its methods.
