## Notes

Thanks to Team Rambo for Upsilon Cat in Stringrolled, their PyWeek 7 (2008) entry: code by Joel Bouchard Lamontagne (logicow), artwork by Joel and Isabelle Bouchard, music by Reduz, sound by Hubert Lamontagne and Coda. The game is in the public domain. Original download: https://pyweek.org/e/Rambo/

The game was converted from Python 2 / pygame 1 to Python 3 / pygame 2 for this port, and runs on a bundled Python 3.10. The level editor (menu entry "2 - Editor") needs a mouse and is skipped in the menu. 
The how-to-play picture now names the gamepad buttons. Progress is saved by ringing a bell, to `stringrolled/data/game.sav`.

## Controls

| Button | Action |
|--|--|
| D-Pad / Left Stick | Move, menu navigation |
| A | Jump, confirm |
| B | Grab / throw the ball (princess) |
| X | Switch between the cat and the princess |
| Start | Confirm |
| Select | Back to the menu (in game), resume (in the menu) |

Up on the D-Pad also jumps. Quit from the menu with "3 - Quit".

## Compile

Built in an Ubuntu 22.04 aarch64 chroot with the distro SDL2 2.26 dev packages (`libsdl2-dev`, `libsdl2-image-dev`, `libsdl2-mixer-dev`, `libsdl2-ttf-dev`, `libfreetype-dev`). The patches folder holds every file used below.

### 1. Python 3.10.12

`glibc-compat.h` binds `hypot`/`hypotf` to their GLIBC_2.17 versions so the interpreter runs on glibc 2.34.

```bash
wget https://www.python.org/ftp/python/3.10.12/Python-3.10.12.tar.xz
tar xf Python-3.10.12.tar.xz
cd Python-3.10.12
./configure --prefix=$PWD/../py --disable-test-modules \
    CFLAGS="-O2 -include /path/to/patches/glibc-compat.h"
make -j$(nproc)
make install
cd ..
```

### 2. pygame 2.6.1

```bash
py/bin/python3.10 -m pip download --no-binary :all: --no-deps pygame==2.6.1
tar xzf pygame-2.6.1.tar.gz
cd pygame-2.6.1
../py/bin/python3.10 buildconfig/config.py -auto
../py/bin/python3.10 setup.py build -j$(nproc)
../py/bin/python3.10 setup.py install
cd ..
```

### 3. Stringrolled

The patch converts the code to Python 3 / pygame 2 (package-relative imports, `pickle` loading of the Python 2 level and save files, Python 2 integer division kept with `//`) and adds the PortMaster changes (scaled fullscreen at 320x200 or 640x400, hidden cursor, editor skipped in the menu, A confirms menus, missing music support doesn't crash). `howto.py` rewrites the key names in the how-to-play picture from the picture's own font.

```bash
wget https://s3.eu-west-2.amazonaws.com/media.pyweek.org/7/Rambo/Stringrolled_4.zip
unzip Stringrolled_4.zip
cd Stringrolled
patch -p1 --binary < /path/to/patches/stringrolled-py3-portmaster.patch
python3 /path/to/patches/howto.py data/img6.png data/img6.png
cd ..
```

`py2div.py`/`divsites.py` are the tools that chose the `//` sites, and `harness/` replays the game logic headless with a stub pygame (`python2 -Qwarnall harness/harness.py <original> 3000` against `python3 harness/harness.py <patched> 3000`) to check that the converted code moves everything exactly like the original.

### 4. Game folder

`stage.sh` copies the interpreter (renamed `stringrolled`), a trimmed standard library, pygame and the game, then byte-compiles everything.

```bash
bash /path/to/patches/stage.sh py Stringrolled out/stringrolled
```
