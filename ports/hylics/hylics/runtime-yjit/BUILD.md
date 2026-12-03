# Hylics ARM64 runtime

- [mkxp-z a8f9d9ee3310](https://github.com/mkxp-z/mkxp-z/tree/a8f9d9ee331034b7778d0f6c3a5603de8b87388f)
- [Ruby 3.3.14 source](https://www.ruby-lang.org/en/news/2026/11/18/ruby-3-3-14-released/) and [official ARM64 Docker build recipe](https://github.com/docker-library/ruby/blob/master/3.3/slim-trixie/Dockerfile)
- [SDL_sound 2.0.4](https://github.com/icculus/SDL_sound/releases/tag/v2.0.4) and [TheoraPlay ec1aad1](https://github.com/icculus/theoraplay/tree/ec1aad1ee43592f216946cdc03b1ee4c4e1e2e59), built from the pinned mkxp-z Meson wraps
- Debian trixie sources for [PhysicsFS 3.0.2-6](https://sources.debian.org/src/libphysfs/3.0.2-6/), [uchardet 0.0.8-1](https://sources.debian.org/src/uchardet/0.0.8-1/), [libtheora 1.2.0~alpha1+dfsg-6](https://sources.debian.org/src/libtheora/1.2.0~alpha1+dfsg-6/), and [libxcrypt 4.4.38-1](https://sources.debian.org/src/libxcrypt/1%3A4.4.38-1/)

Build mkxp-z in Debian trixie with the ARM64 cross compiler, Meson, Ninja, CMake, Bison, and the ARM64 development packages for SDL2, SDL2_image, SDL2_ttf, OpenAL, PhysicsFS, libvorbis, fmt, Pixman, libtheora, uchardet, FluidSynth, GL, GLES, and Ruby 3.3. The Ruby headers and linker files can be extracted from the ARM64 Debian packages when their multiarch dependencies prevent installation.

Use the upstream `linux/meson-arm64.txt` cross file with `pkg-config` and the target `pkg_config_libdir` set to `/usr/lib/aarch64-linux-gnu/pkgconfig` and `/usr/share/pkgconfig`. In `src/meson.build`, remove the non-Windows branch that appends `-static-libstdc++`. In `src/filesystem/filesystemImpl.cpp`, resolve `stdPath` with `const fs::path stdPath = fs::absolute(fs::path(path));` before changing directories. This lets the engine validate the relative `gameFolder` correctly after switching into it.

Configure and build:

```sh
meson setup build --cross-file linux/meson-arm64.txt \
  -Dmri_version=3.3 -Druby_system=enabled -Ddefault_system=auto \
  -Dangle=disabled -Dextra_shaders=disabled -Dgfx_backend=gl \
  -Dopenssl=disabled --buildtype=release -Dstrip=true
ninja -C build
```

Use the installed executable and `scripts/`. Take `libruby.so.3.3.14` and `ruby/3.3.0/` from the official `linux/arm64` image `ruby:3.3.14-slim-trixie` at digest `sha256:cda9dadf8f3f78c2e0021dc2932170ddf461ff1269ab96e0f931320a315c7b7c`. Place the shared library at `lib/libruby-3.3.so.3.3`, which matches the Debian link-time SONAME. Archive the contents of `ruby/3.3.0/` as `stdlib.tar.gz`, with `aarch64-linux/` and the Ruby files at the root of the archive.

Copy the four additional shared libraries from Debian trixie ARM64 packages `libphysfs1 3.0.2-6+b2`, `libuchardet0 0.0.8-1+b2`, `libtheora0 1.2.0~alpha1+dfsg-6` and `libcrypt1 1:4.4.38-1` into `lib/`. Strip debug and unneeded symbols from the bundled shared libraries. At launch the engine uses the firmware's SDL2, graphics drivers, libc, and libstdc++.
