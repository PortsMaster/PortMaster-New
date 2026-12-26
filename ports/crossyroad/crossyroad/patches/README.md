# Crossy Road (PortMaster) - port source

Made with [portmaster-unity](https://github.com/wild1walker/portmaster-unity)'s apk route. No game
files are in here: the player brings their own APK and the first launch installs it.

```sh
setup-rs/tools/pmu.sh port new crossyroad --out <this folder>   # reads port.toml
setup-rs/tools/pmu.sh port package <this folder>                # -> out/crossyroad.zip
```

## The Crashlytics fix

Without Google Play services the game's Firebase app cannot be created, and the first Crashlytics
call in `BootController.Awake` throws a `TypeInitializationException` that ends the boot right after
the age prompt. The setup's `post_install` hook (`hooks/crashlytics.sh`) runs `il2cpp_stub` once,
which turns `Firebase.Crashlytics.Crashlytics`'s static methods into `ret` in the player's own
`libil2cpp.so`.

`il2cpp_stub` (`tools/il2cpp_stub`, static aarch64, built by `[build]`) finds the methods **by
name**: the class and method tokens from `global-metadata.dat` (read straight out of `base.apk`),
then the method pointers from the image's code module in `libil2cpp.so` (via its relocations). No
offsets or hashes are hardcoded, so a newer Crossy Road with the same Firebase SDK is patched the
same way. It refuses (and writes nothing) when a required method is missing, skips cleanly when
the build has no Crashlytics at all, writes atomically, and a second run changes nothing.

Tested on 7.16.0 (267560, Unity 6000.3.29f1): the result is byte-identical to the hand-made patch.
