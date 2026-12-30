# Thanks
Thanks to the [civctp2 Team](https://github.com/civctp2/civctp2) for creating this engine and making it available for free.

## Controls

| Button | Action |
|--|--| 
|DPAD| Move Mouse |
|A/B| Mouse Leftt / Right|
|Y| Next Unit| 
|X| Slow Mouse |
|Start| Next Turn|
|Select| Esc/Menu|

## Building

On Ubuntu 22.04 with AArch64 GCC, autotools, flex, byacc, unzip and ARM64 SDL2, SDL2_image, SDL2_mixer, TIFF and zlib development files, use a fresh checkout.

    git clone https://github.com/civctp2/civctp2
    cd civctp2
    git checkout aac6407aa5aac06a1c2a532f62650c210429cdf1
    git apply /path/to/ctp2/patches/software-cursor.patch
    ./autogen.sh
    export PKG_CONFIG_LIBDIR=/usr/lib/aarch64-linux-gnu/pkgconfig
    CFLAGS="-O2 -g1" CXXFLAGS="-O2 -g1 -fpermissive" ./configure --build=x86_64-linux-gnu --host=aarch64-linux-gnu --disable-sdltest --enable-silent-rules --enable-precisetraderoutecalc
    make -C ctp2_code/gs/dbgen CC=gcc CXX=g++ CPPFLAGS= LDFLAGS=
    make -j14
    aarch64-linux-gnu-strip -o ctp2.aarch64 ctp2_code/ctp/ctp2
    tar czf data.tar.gz ctp2_data

Copy the binary and archive to the port and ctp2_code/mapgen/.libs/*.so to dll/map.
