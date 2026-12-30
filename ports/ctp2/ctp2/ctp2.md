## Call to Power II ARM64 test

Based on Cebion's PortMaster port and civctp2 aac6407. This personal build retains the original controls, profile and compatibility libraries. Movies use FFmpeg 6.1.4. See VIDEO-TEST.md for library build instructions.

Back up the previous launcher and move the old ctp2 directory outside ports. Extract the test zip into ports. Copy ctp2_data, ctp2_program and Scenarios from a clean [GOG installation](https://www.gog.com/en/game/call_to_power_2) into ports/ctp2. First launch overlays the matching upstream files. Start a new game before testing copies of old saves.

## Controls

Use the left stick for the pointer, or the D-pad without sticks. A and B click left and right. X slows the pointer, Y selects the next unit, Start ends the turn and Select sends Escape.

## Compile

On Ubuntu 22.04 with AArch64 GCC, autotools, flex, byacc, unzip and ARM64 SDL2, SDL2_image, SDL2_mixer, TIFF and zlib development files, use a fresh checkout.

    git clone https://github.com/civctp2/civctp2
    cd civctp2
    git checkout aac6407aa5aac06a1c2a532f62650c210429cdf1
    git apply /path/to/ctp2/patches/ffmpeg-cursor.patch
    ./autogen.sh
    export PKG_CONFIG_LIBDIR=/usr/lib/aarch64-linux-gnu/pkgconfig
    CFLAGS="-O2 -g1" CXXFLAGS="-O2 -g1 -fpermissive" ./configure --build=x86_64-linux-gnu --host=aarch64-linux-gnu --disable-sdltest --enable-silent-rules --enable-precisetraderoutecalc --enable-ffmpeg4movies --enable-ffmpeg4movies --enable-ffmpeg4movies
    make -C ctp2_code/gs/dbgen CC=gcc CXX=g++ CPPFLAGS= LDFLAGS=
    make -j14
    aarch64-linux-gnu-strip -o ctp2.aarch64 ctp2_code/ctp/ctp2
    tar czf data.tar.gz ctp2_data

Copy the binary and archive to the port and ctp2_code/mapgen/.libs/*.so to dll/map.

## SDL2_mixer 2.8.1

Use the [upstream source](https://www.libsdl.org/projects/SDL_mixer/release/SDL2_mixer-2.8.1.tar.gz) with ARM64 SDL2 development files and pkg-config configured for the target. From the extracted source directory run

    ./configure --build=x86_64-linux-gnu --host=aarch64-linux-gnu --disable-static --enable-shared --disable-sdltest --disable-music-cmd --disable-music-mod --disable-music-midi --disable-music-gme --disable-music-flac --disable-music-mp3 --disable-music-opus --disable-music-wavpack --enable-music-wave --enable-music-ogg --enable-music-ogg-stb --disable-music-ogg-vorbis --disable-music-ogg-tremor
    make -j12 build/libSDL2_mixer.la
    aarch64-linux-gnu-strip -o libSDL2_mixer-2.0.so.0 build/.libs/libSDL2_mixer-2.0.so.0
